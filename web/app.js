'use strict';

const CURVE = 'P-256';
const INFO = new TextEncoder().encode('FP-Kriptografi-ECC-Secure-Note-v1');
const byId = (id) => document.getElementById(id);
let generatedKeys = null;

function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(value) {
  if (typeof value !== 'string' || value.length > 150_000_000) throw new Error('Data Base64 tidak valid atau terlalu besar.');
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function randomBytes(length) {
  return crypto.getRandomValues(new Uint8Array(length));
}

function safeFileName(name) {
  const cleaned = String(name || 'catatan.bin').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '').slice(0, 180);
  return cleaned || 'catatan.bin';
}

function aadFor(envelope) {
  return new TextEncoder().encode(JSON.stringify({
    format: envelope.format,
    version: envelope.version,
    curve: envelope.curve,
    kdf: envelope.kdf,
    cipher: envelope.cipher,
    ephemeralPublicKey: envelope.ephemeralPublicKey,
    salt: envelope.salt,
    nonce: envelope.nonce,
    fileName: envelope.fileName,
    contentType: envelope.contentType,
  }));
}

function validateJwk(jwk, privateRequired) {
  if (!jwk || jwk.kty !== 'EC' || jwk.crv !== CURVE || !jwk.x || !jwk.y || (privateRequired && !jwk.d)) {
    throw new Error(`File kunci tidak valid. Gunakan kunci ECC ${CURVE} dari aplikasi ini.`);
  }
}

async function readJsonFile(file, label) {
  if (!file) throw new Error(`${label} belum dipilih.`);
  try { return JSON.parse(await file.text()); }
  catch { throw new Error(`${label} bukan file JSON yang valid.`); }
}

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function showStatus(message, isError = false) {
  const box = byId('status');
  box.hidden = false;
  box.classList.toggle('error', isError);
  byId('status-icon').textContent = isError ? '!' : '✓';
  byId('status-message').textContent = message;
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

async function withButtonBusy(button, task) {
  button.disabled = true;
  try { await task(); }
  catch (error) { showStatus(error?.name === 'OperationError' ? 'Dekripsi gagal. Private key tidak cocok atau file/envelope telah berubah.' : (error.message || 'Terjadi kesalahan.'), true); }
  finally { button.disabled = false; }
}

async function generateKeys() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: CURVE }, true, ['deriveBits']);
  const [publicJwk, privateJwk] = await Promise.all([
    crypto.subtle.exportKey('jwk', pair.publicKey),
    crypto.subtle.exportKey('jwk', pair.privateKey),
  ]);
  generatedKeys = { publicJwk, privateJwk };
  byId('key-downloads').hidden = false;
  showStatus('Pasangan kunci berhasil dibuat di memori browser. Unduh masing-masing key; jaga private key dengan aman.');
}

async function deriveAesKey(sharedSecret, salt, usage) {
  const material = await crypto.subtle.importKey('raw', sharedSecret, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info: INFO },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage],
  );
}

async function encryptFile() {
  const file = byId('encrypt-file').files[0];
  const recipientFile = byId('recipient-public-key').files[0];
  if (!file) throw new Error('Pilih file yang ingin dienkripsi.');
  if (file.size > 50 * 1024 * 1024) throw new Error('Untuk demo browser, gunakan file maksimal 50 MB.');
  const publicJwk = await readJsonFile(recipientFile, 'Public key penerima');
  validateJwk(publicJwk, false);
  const recipientPublic = await crypto.subtle.importKey('jwk', publicJwk, { name: 'ECDH', namedCurve: CURVE }, false, []);
  const ephemeralPair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: CURVE }, true, ['deriveBits']);
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: recipientPublic }, ephemeralPair.privateKey, 256);
  const ephemeralPublicKey = await crypto.subtle.exportKey('jwk', ephemeralPair.publicKey);
  const salt = randomBytes(16);
  const nonce = randomBytes(12);
  const aesKey = await deriveAesKey(shared, salt, 'encrypt');
  const envelope = {
    format: 'ecc-secure-note', version: 1, curve: CURVE,
    kdf: 'HKDF-SHA-256', cipher: 'AES-256-GCM',
    ephemeralPublicKey,
    salt: bytesToBase64(salt), nonce: bytesToBase64(nonce),
    fileName: safeFileName(file.name), contentType: file.type || 'application/octet-stream',
  };
  const ciphertextAndTag = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce, additionalData: aadFor(envelope), tagLength: 128 },
    aesKey,
    await file.arrayBuffer(),
  );
  envelope.ciphertextAndTag = bytesToBase64(new Uint8Array(ciphertextAndTag));
  downloadBlob(new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' }), `${safeFileName(file.name)}.ecc.json`);
  showStatus('File berhasil dienkripsi. Envelope sudah diunduh dan siap dikirim ke penerima.');
}

async function decryptFile() {
  const envelopeFile = byId('encrypted-file').files[0];
  const privateFile = byId('recipient-private-key').files[0];
  if (!envelopeFile) throw new Error('Pilih envelope terenkripsi.');
  const envelope = await readJsonFile(envelopeFile, 'Envelope');
  const privateJwk = await readJsonFile(privateFile, 'Private key penerima');
  validateJwk(privateJwk, true);
  if (envelope.format !== 'ecc-secure-note' || envelope.version !== 1 || envelope.curve !== CURVE ||
      envelope.kdf !== 'HKDF-SHA-256' || envelope.cipher !== 'AES-256-GCM' || !envelope.ephemeralPublicKey) {
    throw new Error('Format atau versi envelope tidak didukung.');
  }
  const privateKey = await crypto.subtle.importKey('jwk', privateJwk, { name: 'ECDH', namedCurve: CURVE }, false, ['deriveBits']);
  const ephemeralPublic = await crypto.subtle.importKey('jwk', envelope.ephemeralPublicKey, { name: 'ECDH', namedCurve: CURVE }, false, []);
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: ephemeralPublic }, privateKey, 256);
  const salt = base64ToBytes(envelope.salt);
  const nonce = base64ToBytes(envelope.nonce);
  if (salt.length !== 16 || nonce.length !== 12) throw new Error('Parameter salt atau nonce tidak valid.');
  const aesKey = await deriveAesKey(shared, salt, 'decrypt');
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: nonce, additionalData: aadFor(envelope), tagLength: 128 },
    aesKey,
    base64ToBytes(envelope.ciphertextAndTag),
  );
  const outputName = `pulih-${safeFileName(envelope.fileName)}`;
  downloadBlob(new Blob([plaintext], { type: envelope.contentType || 'application/octet-stream' }), outputName);
  showStatus(`File berhasil dipulihkan sebagai “${outputName}”. Tag GCM terverifikasi.`);
}

function bindFilePicker(inputId, labelId, fallback) {
  byId(inputId).addEventListener('change', (event) => {
    const file = event.target.files[0];
    byId(labelId).textContent = file ? `${file.name} · ${formatSize(file.size)}` : fallback;
  });
}

function formatSize(size) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function init() {
  if (!globalThis.crypto?.subtle) {
    showStatus('Web Crypto tidak tersedia. Jalankan aplikasi melalui http://localhost, bukan dengan membuka file HTML langsung.', true);
    return;
  }
  byId('generate-keys').addEventListener('click', (event) => withButtonBusy(event.currentTarget, generateKeys));
  byId('download-public').addEventListener('click', () => {
    if (generatedKeys) downloadBlob(new Blob([JSON.stringify(generatedKeys.publicJwk, null, 2)], { type: 'application/json' }), 'ecc-public-key.json');
  });
  byId('download-private').addEventListener('click', () => {
    if (generatedKeys) downloadBlob(new Blob([JSON.stringify(generatedKeys.privateJwk, null, 2)], { type: 'application/json' }), 'ecc-private-key.json');
  });
  byId('encrypt-button').addEventListener('click', (event) => withButtonBusy(event.currentTarget, encryptFile));
  byId('decrypt-button').addEventListener('click', (event) => withButtonBusy(event.currentTarget, decryptFile));
  byId('status-close').addEventListener('click', () => { byId('status').hidden = true; });
  bindFilePicker('encrypt-file', 'encrypt-file-name', 'TXT, PDF, gambar, dan lainnya');
  bindFilePicker('recipient-public-key', 'recipient-key-name', 'Pilih file public key');
  bindFilePicker('encrypted-file', 'encrypted-file-name', 'File .ecc atau .json');
  bindFilePicker('recipient-private-key', 'private-key-name', 'Pilih file private key');
}

document.addEventListener('DOMContentLoaded', init);
