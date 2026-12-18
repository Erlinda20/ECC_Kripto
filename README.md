# ECC Secure Note

**Mata kuliah:** Kriptografi A

| Nama Anggota | NRP |
|---|---|
| Oryza Qiara Ramadhani | 5027241084 |
| Christiano Ronaldo | 5027241025 |
| Erlinda Annisa Zahra | 5027241108 |


ECC Secure Note adalah prototipe pembelajaran untuk mengenkripsi file bagi pemilik kunci ECC. Penerima membagikan public key dan menjaga private key. Pengirim memakai **ECDH P-256** untuk memperoleh shared secret, menurunkannya menggunakan **HKDF-SHA-256**, kemudian mengenkripsi file dengan **AES-256-GCM**.

ECC adalah inti pembentukan kunci pada proyek ini. ECDH menyepakati shared secret; AES-GCM yang menggunakan kunci turunan tersebut untuk mengenkripsi file dan mendeteksi perubahan. Proyek menyediakan CLI Python dan demo web lokal. Kedua implementasi memakai format kunci dan envelope yang berbeda, sehingga file dari satu implementasi tidak langsung kompatibel dengan implementasi lainnya.

> **Disclaimer:** proyek ini dibuat untuk tugas akademik dan demonstrasi. Jangan gunakan private key penting atau file rahasia sungguhan. Skema ini belum mengautentikasi identitas pengirim dan tidak diklaim siap untuk penggunaan produksi.

## 1. Project Objectives

Tujuan pengembangan proyek ini adalah:

- Menjelaskan ECDH pada kurva P-256 sebagai mekanisme kesepakatan kunci.
- Menurunkan shared secret dengan HKDF-SHA-256 menjadi kunci AES 256-bit.
- Mengenkripsi dan mendekripsi file dengan AES-256-GCM.
- Menunjukkan bahwa perubahan ciphertext dan penggunaan private key yang salah menyebabkan autentikasi gagal.
- Menganalisis asumsi, batasan, serta risiko keamanan skema.

## 2. Technology Stack

| Komponen | Teknologi | Kegunaan |
|---|---|---|
| CLI | Python 3.10+ | Pembuatan kunci, enkripsi, dan dekripsi file |
| Primitive kriptografi CLI | Python `cryptography` | ECDH P-256, HKDF-SHA-256, AES-GCM, serialisasi kunci |
| Demo browser | HTML, CSS, JavaScript | Antarmuka demo interaktif |
| Primitive kriptografi web | Web Crypto API | ECDH P-256, HKDF-SHA-256, AES-GCM |
| Server aset demo | Node.js 18+ | Menyajikan file web secara lokal pada loopback |
| Format kunci CLI | PEM / DER | Menyimpan key pair dan ephemeral public key |
| Format kunci web | JSON JWK | Mengimpor dan mengekspor key pair browser |
| Version control | Git | Kolaborasi dan pengelolaan versi |
| Pengujian | Pengujian manual (CLI & Web Demo) | Verifikasi enkripsi, dekripsi, integritas ciphertext, dan penolakan kunci salah |

## 3. System Architecture

```text
                         ECC SECURE NOTE
                                |
              +-----------------+-----------------+
              |                                   |
          Python CLI                         Web Demo Lokal
       ecc_secure_note.py                 web/index.html + app.js
              |                                   |
              +----------- Crypto Primitives -----+
                                |
           ECDH P-256 -> HKDF-SHA-256 -> AES-256-GCM
                                |
           Key pair + envelope + file terenkripsi
```

### Tanggung jawab komponen

- **Penerima:** membuat key pair ECC, membagikan public key, serta menjaga private key.
- **Pengirim:** memverifikasi public key penerima, membuat ephemeral key, menghitung ECDH, dan menghasilkan envelope terenkripsi.
- **Penerima saat dekripsi:** memakai private key dan ephemeral public key untuk memperoleh ulang kunci, memverifikasi tag AES-GCM, lalu memulihkan file.
- **CLI Python:** menyediakan operasi file melalui argumen terminal.
- **Web demo:** menjalankan operasi kriptografi di browser. Server Node lokal hanya menyajikan aset statis dan bind ke `127.0.0.1`.

**Catatan deployment:** transfer envelope antar pengguna dilakukan secara manual di luar prototipe ini. Aplikasi tidak menyediakan server transfer, akun pengguna, atau pertukaran key lewat jaringan.

## 4. Cryptographic Workflow

### Phase 1 - Pembuatan key pair penerima

Penerima membuat private scalar acak `d_R` pada kurva P-256. Public key dihitung sebagai `Q_R = d_R G`. Private key dijaga rahasia, sedangkan public key dapat diberikan ke pengirim setelah identitasnya diverifikasi.

### Phase 2 - Ephemeral key dan ECDH

Untuk setiap file, pengirim membuat pasangan kunci sementara `(d_E, Q_E)`, dengan `Q_E = d_E G`. Pengirim menghitung ECDH menggunakan `d_E` dan `Q_R`; penerima kemudian menghitung ECDH menggunakan `d_R` dan `Q_E`.

```text
Pengirim : d_E Q_R = d_E d_R G
Penerima : d_R Q_E = d_R d_E G
Hasil    : shared secret yang sama
```

Private key tidak dikirim. Ephemeral public key disimpan di envelope agar penerima dapat menghitung shared secret yang sama.

### Phase 3 - Derivasi kunci

Shared secret diproses oleh HKDF dengan SHA-256, salt acak 16 byte, label konteks, dan panjang output 32 byte. Hasilnya adalah kunci AES 256-bit. Salt bukan rahasia dan dimasukkan ke envelope.

### Phase 4 - Enkripsi dan envelope

AES-256-GCM mengenkripsi file menggunakan nonce 12 byte dan tag autentikasi 128-bit. Jika dekripsi gagal memvalidasi tag, plaintext tidak boleh dianggap valid. Envelope menyimpan parameter publik yang diperlukan, metadata yang didukung, dan ciphertext beserta tag. Private key dan shared secret tidak dimasukkan ke envelope.

### Perbedaan format implementasi

| Properti | CLI Python | Demo web |
|---|---|---|
| Public/private key | PEM | JSON JWK |
| Ephemeral public key pada envelope | DER, Base64 | JWK |
| Envelope | JSON versi 1 | JSON dengan label format/algoritma |
| AAD | Prefix protokol dan ephemeral public key DER | Header envelope, termasuk metadata |

Kedua implementasi mengikuti alur kriptografi yang sama, tetapi format kunci dan envelope tidak interoperabel.

## 5. Application Features

### Python CLI

- Membuat pasangan kunci ECC P-256 untuk penerima.
- Membaca public key dan private key dari PEM.
- Mengenkripsi file dan menghasilkan envelope JSON.
- Mendekripsi envelope dengan private key yang cocok.
- Memvalidasi versi envelope, kurva, Base64, panjang salt, nonce, dan ephemeral public key.
- Menolak overwrite output secara default; `--force` dapat dipakai untuk menimpa dengan sengaja.
- Menolak dekripsi saat tag GCM tidak valid.

### Web Demo

- Membuat dan mengunduh public key serta private key dalam format JWK.
- Memilih file dan public key penerima untuk enkripsi.
- Mengunduh envelope terenkripsi dalam format JSON.
- Memulihkan file memakai private key yang cocok.
- Menampilkan status operasi berhasil atau gagal.
- Memproses file di browser; server lokal hanya menyajikan aset.
- Membatasi file demo hingga 50 MB.

### Fitur yang belum tersedia

- Autentikasi identitas penerima/pengirim atau verifikasi fingerprint otomatis.
- Transfer file antar pengguna melalui server aplikasi.
- Tanda tangan digital pengirim.
- Manajemen identitas, rotasi, pencabutan, atau backup kunci.
- Streaming untuk file besar.
- Interoperabilitas envelope antara CLI dan demo web.

## 6. Team - Jobdesk

| Nama anggota | NRP | Modul fokus | Tanggung jawab |
|---|---|---|---|
| Oryza Qiara Ramadhani | 5027241084 | Python CLI (`ecc_secure_note.py`) | Pembuatan keygen, enkripsi, dan derivasi kunci |
| Christiano Ronaldo | 5027241025 | Python CLI & Pengujian | Dekripsi, validasi envelope, dan pengujian skenario error |
| Erlinda Annisa Zahra | 5027241108 | Web Demo (`web/`) & Dokumentasi | Antarmuka web, Web Crypto API, server lokal, dan dokumentasi |

## 7. Core Code Index

README ini tidak memuat seluruh source code. Indeks di bawah menunjuk fungsi inti pada masing-masing modul; kode lengkap berada pada file source.

| Anggota | File / fungsi inti | Fokus |
|---|---|---|
| Oryza Qiara Ramadhani | `ecc_secure_note.py`: `_derive_key`, `command_keygen`, `command_encrypt` | Pembuatan key pair, ECDH, derivasi kunci HKDF, dan enkripsi AES-GCM |
| Christiano Ronaldo | `ecc_secure_note.py`: `command_decrypt`, `_read_private_key`, `_write_bytes` | Validasi envelope, dekripsi, dan penanganan error/tag invalid |
| Erlinda Annisa Zahra | `web/app.js`, `web/server.js`, `build_parser`, `main` | Alur Web Crypto API di browser dan server aset statis lokal |

### 7.1 Bagian Oryza — Keygen, Derivasi Kunci, dan Enkripsi CLI

Oryza memegang alur pembuatan pasangan kunci penerima, derivasi kunci simetris dari *shared secret* ECDH, serta proses enkripsi file pada `ecc_secure_note.py`.

#### O-01 `_derive_key`
File: `ecc_secure_note.py` (baris 49-55)

```python
def _derive_key(shared_secret: bytes, salt: bytes) -> bytes:
    return HKDF(
        algorithm=hashes.SHA256(),
        length=32,
        salt=salt,
        info=HKDF_INFO,
    ).derive(shared_secret)
```

**Penjelasan singkat:** Fungsi ini menurunkan `shared_secret` hasil ECDH menjadi kunci simetris AES 256-bit (32 byte) menggunakan HKDF-SHA-256. `salt` acak 16 byte memastikan kunci turunan selalu berbeda meski *shared secret* sama, dan `info=HKDF_INFO` mengikat kunci ke konteks protokol aplikasi ini.

#### O-02 `command_keygen`
File: `ecc_secure_note.py` (baris 107-128)

```python
def command_keygen(args: argparse.Namespace) -> None:
    private_path = Path(args.private_key)
    public_path = Path(args.public_key)
    if private_path.resolve() == public_path.resolve():
        raise UserInputError("Path private key dan public key harus berbeda.")
    if not args.force and (private_path.exists() or public_path.exists()):
        raise UserInputError("File kunci sudah ada; pilih nama lain atau gunakan --force.")

    private_key = ec.generate_private_key(ec.SECP256R1())
    private_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    )
    public_pem = private_key.public_key().public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    )
    _write_bytes(private_path, private_pem, args.force)
    _write_bytes(public_path, public_pem, args.force)
    print(f"Pasangan kunci P-256 dibuat: {private_path} dan {public_path}")
    print("Jaga private key tetap rahasia; bagikan public key setelah memverifikasi identitasnya.")
```

**Penjelasan singkat:** Fungsi ini membuat pasangan kunci ECC pada kurva `SECP256R1` (P-256). Sebelum menulis file, ia memastikan path private dan public key berbeda serta menolak menimpa file yang sudah ada kecuali `--force` diberikan. Private key disimpan dalam format PEM PKCS#8 dan public key dalam format PEM SubjectPublicKeyInfo.

#### O-03 `command_encrypt`
File: `ecc_secure_note.py` (baris 131-156)

```python
def command_encrypt(args: argparse.Namespace) -> None:
    recipient_public = _read_public_key(Path(args.recipient_public))
    plaintext = _read_input(Path(args.input))

    ephemeral_private = ec.generate_private_key(ec.SECP256R1())
    ephemeral_public_der = ephemeral_private.public_key().public_bytes(
        encoding=serialization.Encoding.DER,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    )
    shared_secret = ephemeral_private.exchange(ec.ECDH(), recipient_public)
    salt = os.urandom(SALT_SIZE)
    nonce = os.urandom(NONCE_SIZE)
    key = _derive_key(shared_secret, salt)
    ciphertext = AESGCM(key).encrypt(nonce, plaintext, _aad(ephemeral_public_der))

    envelope = {
        "version": VERSION,
        "curve": CURVE_NAME,
        "ephemeral_public_key": _b64encode(ephemeral_public_der),
        "salt": _b64encode(salt),
        "nonce": _b64encode(nonce),
        "ciphertext": _b64encode(ciphertext),
    }
    encoded = (json.dumps(envelope, indent=2) + "\n").encode("utf-8")
    _write_bytes(Path(args.output), encoded, args.force)
    print(f"File terenkripsi: {args.output}")
```

**Penjelasan singkat:** Setiap enkripsi membuat *ephemeral key pair* P-256 baru, lalu menghitung `shared_secret` dengan public key penerima via ECDH. `salt` (16 byte) dan `nonce` (12 byte) dibuat acak, kunci AES-256 diturunkan lewat `_derive_key`, dan plaintext dienkripsi dengan AES-GCM menggunakan AAD (`_aad(ephemeral_public_der)`). Semua parameter publik dan ciphertext dikemas ke dalam envelope JSON.

---

### 7.2 Bagian Christiano — Validasi Kunci, Penulisan Aman, dan Dekripsi CLI

Christiano memegang pembacaan private key, penulisan output yang aman dari overwrite tidak sengaja, serta seluruh validasi dan dekripsi envelope pada `ecc_secure_note.py`.

#### C-01 `_read_private_key`
File: `ecc_secure_note.py` (baris 70-81)

```python
def _read_private_key(path: Path) -> ec.EllipticCurvePrivateKey:
    try:
        key = serialization.load_pem_private_key(path.read_bytes(), password=None)
    except (OSError, ValueError, TypeError) as exc:
        raise UserInputError(
            f"Tidak dapat membaca private key (format PEM tanpa password): {path}"
        ) from exc
    if not isinstance(key, ec.EllipticCurvePrivateKey) or not isinstance(
        key.curve, ec.SECP256R1
    ):
        raise UserInputError("Private key harus berupa ECC P-256 (secp256r1).")
    return key
```

**Penjelasan singkat:** Fungsi ini membaca file PEM private key tanpa password dan memvalidasi bahwa kunci tersebut benar-benar kunci privat ECC pada kurva P-256 (`SECP256R1`). Jika file rusak, tidak ditemukan, atau memakai kurva lain, fungsi melempar `UserInputError` agar program berhenti dengan pesan yang jelas.

#### C-02 `_write_bytes`
File: `ecc_secure_note.py` (baris 84-97)

```python
def _write_bytes(path: Path, data: bytes, force: bool) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    flags = os.O_WRONLY | os.O_CREAT | (os.O_TRUNC if force else os.O_EXCL)
    try:
        fd = os.open(path, flags, 0o600)
    except FileExistsError as exc:
        raise UserInputError(f"File sudah ada: {path} (gunakan --force untuk menimpa).") from exc
    except OSError as exc:
        raise UserInputError(f"Tidak dapat membuat file: {path}: {exc}") from exc
    try:
        with os.fdopen(fd, "wb") as output:
            output.write(data)
    except OSError as exc:
        raise UserInputError(f"Gagal menulis file: {path}: {exc}") from exc
```

**Penjelasan singkat:** `_write_bytes` menulis file menggunakan `os.open` dengan flag `O_EXCL` secara default sehingga tidak pernah menimpa file yang sudah ada tanpa `--force`. Izin file diset `0o600` agar hanya pemilik yang dapat membaca/menulis, dan direktori induk dibuat otomatis jika belum ada.

#### C-03 `command_decrypt`
File: `ecc_secure_note.py` (baris 159-201)

```python
def command_decrypt(args: argparse.Namespace) -> None:
    private_key = _read_private_key(Path(args.private_key))
    raw_envelope = _read_input(Path(args.input))
    try:
        envelope = json.loads(raw_envelope)
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise UserInputError("Envelope bukan JSON UTF-8 yang valid.") from exc
    if not isinstance(envelope, dict):
        raise UserInputError("Envelope harus berupa objek JSON.")
    if envelope.get("version") != VERSION:
        raise UserInputError("Versi envelope tidak didukung.")
    if envelope.get("curve") != CURVE_NAME:
        raise UserInputError("Envelope tidak memakai kurva P-256 yang didukung.")

    ephemeral_der = _b64decode(envelope.get("ephemeral_public_key"), "ephemeral_public_key")
    salt = _b64decode(envelope.get("salt"), "salt")
    nonce = _b64decode(envelope.get("nonce"), "nonce")
    ciphertext = _b64decode(envelope.get("ciphertext"), "ciphertext")
    if len(salt) != SALT_SIZE:
        raise UserInputError("Panjang salt tidak valid.")
    if len(nonce) != NONCE_SIZE:
        raise UserInputError("Panjang nonce tidak valid.")

    try:
        ephemeral_public = serialization.load_der_public_key(ephemeral_der)
    except ValueError as exc:
        raise UserInputError("Public key sementara dalam envelope tidak valid.") from exc
    if not isinstance(ephemeral_public, ec.EllipticCurvePublicKey) or not isinstance(
        ephemeral_public.curve, ec.SECP256R1
    ):
        raise UserInputError("Public key sementara harus ECC P-256.")

    shared_secret = private_key.exchange(ec.ECDH(), ephemeral_public)
    key = _derive_key(shared_secret, salt)
    try:
        plaintext = AESGCM(key).decrypt(nonce, ciphertext, _aad(ephemeral_der))
    except InvalidTag as exc:
        raise UserInputError(
            "Autentikasi gagal: kunci salah atau envelope/ciphertext telah diubah."
        ) from exc

    _write_bytes(Path(args.output), plaintext, args.force)
    print(f"File berhasil didekripsi: {args.output}")
```

**Penjelasan singkat:** Fungsi ini memvalidasi struktur JSON envelope, versi, kurva, panjang `salt` (16 byte) dan `nonce` (12 byte), serta validitas *ephemeral public key* P-256. Setelah itu, penerima menghitung ulang `shared_secret` dan kunci AES-256, lalu mendekripsi dengan AES-GCM. Jika ciphertext atau AAD diubah atau private key salah, `InvalidTag` ditangkap dan diubah menjadi pesan error tanpa menulis plaintext.

---

### 7.3 Bagian Erlinda — Web Crypto Demo, Server Lokal, dan Entry Point CLI

Erlinda memegang implementasi Web Crypto API di `web/app.js`, server aset statis lokal di `web/server.js`, serta entry point CLI (`build_parser` dan `main`) di `ecc_secure_note.py`.

#### E-01 `generateKeys`
File: `web/app.js` (baris 86-95)

```javascript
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
```

**Penjelasan singkat:** Fungsi ini membuat pasangan kunci ECDH P-256 langsung di browser menggunakan `crypto.subtle.generateKey`, lalu mengekspor keduanya ke format JSON JWK agar pengguna bisa mengunduh public key dan private key secara terpisah.

#### E-02 `deriveAesKey`
File: `web/app.js` (baris 97-106)

```javascript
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
```

**Penjelasan singkat:** `deriveAesKey` mengimpor `sharedSecret` mentah sebagai materi HKDF, lalu menurunkan kunci AES-GCM 256-bit dengan hash SHA-256, `salt`, dan `INFO`. Parameter `usage` membatasi kunci hanya untuk `'encrypt'` atau `'decrypt'`.

#### E-03 `encryptFile`
File: `web/app.js` (baris 108-137)

```javascript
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
```

**Penjelasan singkat:** `encryptFile` membatasi ukuran file demo maksimal 50 MB, memvalidasi JWK public key penerima, membuat *ephemeral key pair*, menghitung 256-bit *shared secret* via `deriveBits`, menurunkan kunci AES-256, dan mengenkripsi isi file dengan AES-GCM (tag 128-bit dan AAD dari header envelope). Hasilnya diunduh sebagai file `.ecc.json`.

#### E-04 `decryptFile`
File: `web/app.js` (baris 139-165)

```javascript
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
```

**Penjelasan singkat:** `decryptFile` memeriksa metadata envelope, mengimpor private key JWK dan *ephemeral public key* dari envelope, menghitung ulang *shared secret* dan kunci AES-256, lalu memanggil `crypto.subtle.decrypt`. Jika tag GCM tidak cocok, Web Crypto melempar error sehingga file tidak dipulihkan.

#### E-05 Server Aset Lokal
File: `web/server.js` (baris 18-42)

```javascript
http.createServer((request, response) => {
  const target = FILES.get(new URL(request.url, `http://${HOST}:${PORT}`).pathname);
  if (!target) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Not found');
    return;
  }
  try {
    const content = fs.readFileSync(path.join(ROOT, target[0]));
    response.writeHead(200, {
      'Content-Type': target[1],
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    });
    response.end(content);
  } catch {
    response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Unable to read app asset');
  }
}).listen(PORT, HOST, () => {
  console.log(`Ruang Aman berjalan di http://${HOST}:${PORT}`);
  console.log('Server hanya menerima koneksi lokal dari komputer ini. Tekan Ctrl+C untuk berhenti.');
});
```

**Penjelasan singkat:** Server HTTP Node.js ini hanya menyajikan file statis yang terdaftar di `FILES` pada `127.0.0.1:8765` dan mengembalikan `404` untuk route lain. Header keamanan seperti `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, dan `Cache-Control: no-store` dipasang agar demo berjalan aman di konteks lokal tanpa menyimpan data pengguna di server.

#### E-06 `build_parser` dan `main`
File: `ecc_secure_note.py` (baris 204-244)

```python
def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Enkripsi file dengan ECDH P-256, HKDF-SHA-256, dan AES-256-GCM."
    )
    commands = parser.add_subparsers(dest="command", required=True)

    keygen = commands.add_parser("keygen", help="buat pasangan kunci ECC penerima")
    keygen.add_argument("--private-key", required=True, help="path output private key PEM")
    keygen.add_argument("--public-key", required=True, help="path output public key PEM")
    keygen.add_argument("--force", action="store_true", help="izinkan menimpa file yang ada")
    keygen.set_defaults(handler=command_keygen)

    encrypt = commands.add_parser("encrypt", help="enkripsi file untuk pemilik public key")
    encrypt.add_argument("--recipient-public", required=True, help="path public key penerima")
    encrypt.add_argument("--input", required=True, help="file plaintext")
    encrypt.add_argument("--output", required=True, help="path envelope JSON")
    encrypt.add_argument("--force", action="store_true", help="izinkan menimpa file output")
    encrypt.set_defaults(handler=command_encrypt)

    decrypt = commands.add_parser("decrypt", help="dekripsi envelope dengan private key")
    decrypt.add_argument("--private-key", required=True, help="path private key penerima")
    decrypt.add_argument("--input", required=True, help="path envelope JSON")
    decrypt.add_argument("--output", required=True, help="path file plaintext hasil dekripsi")
    decrypt.add_argument("--force", action="store_true", help="izinkan menimpa file output")
    decrypt.set_defaults(handler=command_decrypt)
    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()
    try:
        args.handler(args)
    except UserInputError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    return 0
```

**Penjelasan singkat:** `build_parser` mendefinisikan tiga subcommand CLI (`keygen`, `encrypt`, `decrypt`) beserta argumen wajib dan flag `--force`, lalu mengikat masing-masing ke handler-nya. `main` memanggil handler terpilih dan menangkap `UserInputError` agar error ditampilkan rapi ke `stderr` dengan exit code `1` tanpa traceback.

## 8. Repository Structure

```text
ECC_Kripto/
|-- ecc_secure_note.py          # Implementasi CLI ECDH + HKDF + AES-GCM
|-- requirements.txt            # Dependensi Python
|-- README.md                   # Dokumentasi proyek (template ini)
|-- LAPORAN.md                  # Draf laporan dan tabel hasil uji
|-- SCRIPT-VIDEO.md             # Naskah demo/presentasi
|-- PENJELASAN-KODE.md          # Naskah penjelasan kode
|-- PENJELASAN-SELURUH-KODE.md  # Referensi walkthrough source
`-- web/
    |-- server.js               # Server aset lokal
    |-- index.html              # Antarmuka demo browser
    |-- app.js                  # Operasi Web Crypto API
    |-- styles.css              # Gaya antarmuka
    `-- README.md               # Petunjuk khusus web demo
```

## 9. Installation and Setup

### Prerequisites

- Python 3.10 atau lebih baru untuk CLI.
- Node.js 18 atau lebih baru untuk web demo.
- Browser modern dengan Web Crypto API.
- Git (opsional jika repository sudah tersedia secara lokal).

### Python CLI

Dari root repository:

```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
py -m pip install -r requirements.txt
```

Jika aktivasi virtual environment diblokir PowerShell, jalankan `.venv\Scripts\python.exe` secara langsung.

#### Buat key pair penerima

```powershell
py ecc_secure_note.py keygen --private-key penerima_private.pem --public-key penerima_public.pem
```

#### Enkripsi file

```powershell
py ecc_secure_note.py encrypt --recipient-public penerima_public.pem --input pesan.txt --output pesan.ecc.json
```

#### Dekripsi file

```powershell
py ecc_secure_note.py decrypt --private-key penerima_private.pem --input pesan.ecc.json --output pesan_dibuka.txt
```

Lihat opsi lengkap dengan `py ecc_secure_note.py --help`. Output yang sudah ada tidak ditimpa tanpa `--force`.

### Web Demo

Dari root repository:

```powershell
cd web
node server.js
```

Buka `http://127.0.0.1:8765`. Biarkan terminal tetap terbuka selama demo; tekan `Ctrl+C` untuk menghentikan server. Jangan membuka `index.html` langsung dari File Explorer karena Web Crypto API memerlukan secure context seperti localhost.

Langkah demo browser:

1. Klik **Generate key pair**, lalu unduh public key dan private key demo.
2. Pilih file uji dan public key penerima, lalu klik **Enkripsi file**.
3. Pilih envelope hasil enkripsi dan private key yang cocok, lalu klik **Dekripsi file**.
4. Bandingkan file asli dengan hasil pemulihan.
5. Ulangi dengan private key berbeda atau envelope yang diubah untuk mendemonstrasikan kegagalan autentikasi.

## 10. Testing Plan and Results

Skenario pengujian yang dijalankan untuk memverifikasi alur normal dan penolakan error:

| Skenario | Langkah | Status | Catatan |
|---|---|---|---|
| Alur normal | Keygen, encrypt, decrypt, bandingkan file asli dan hasil | Direncanakan / Siap uji | File hasil dekripsi harus identik dengan file asli |
| Ciphertext diubah | Ubah nilai ciphertext lalu decrypt | Direncanakan / Siap uji | Dekripsi harus gagal dengan error autentikasi tag (`InvalidTag`) |
| Private key salah | Decrypt dengan key pair lain | Direncanakan / Siap uji | Dekripsi harus gagal karena shared secret berbeda |
| Envelope rusak | Hapus field atau rusak JSON/Base64 | Direncanakan / Siap uji | Program menolak envelope dengan pesan error validasi |
| Output sudah ada | Ulangi output path tanpa `--force` | Direncanakan / Siap uji | Program menolak menimpa file yang sudah ada |
| Web demo | Jalankan keygen, encrypt, decrypt di browser | Direncanakan / Siap uji | Operasi berjalan lokal di browser melalui `http://127.0.0.1:8765` |

## 11. Development Workflow

| Branch / pekerjaan | Penanggung jawab | Status |
|---|---|---|
| `feature/cli` | Oryza Qiara Ramadhani & Christiano Ronaldo | Selesai |
| `feature/web-demo` | Erlinda Annisa Zahra | Selesai |
| `docs-and-report` | Seluruh anggota | Dalam pengerjaan |
| Integrasi dan review | Seluruh anggota | Dalam pengerjaan |

Panduan kolaborasi:

- Sepakati format envelope dan batas tanggung jawab sebelum mengubah antarmuka modul.
- Catat anggota yang mengerjakan implementasi, pengujian, laporan, dan video secara akurat.
- Gunakan commit message yang menjelaskan perubahan.
- Jangan commit private key, file rahasia, atau envelope berisi data sensitif.
- Uji perubahan yang memengaruhi kriptografi sebelum menggabungkannya.

## 12. Project Status

| Komponen | Status |
|---|---|
| CLI key generation | Selesai |
| CLI encryption/decryption | Selesai |
| Web key generation | Selesai |
| Web encryption/decryption | Selesai |
| Pengujian integritas dan kunci salah | Siap uji |
| Laporan & Video demo | Dalam pengerjaan |

## 13. Security Limitations

Proyek ini adalah demonstrasi akademik dengan batasan berikut:

- ECDH tidak mengautentikasi identitas public key. Jika key penerima diganti penyerang, risiko man-in-the-middle tetap ada.
- Skema tidak membuktikan identitas pengirim dan tidak menyediakan tanda tangan digital/non-repudiasi.
- Private key CLI disimpan dalam PEM tanpa password; private key demo web diunduh sebagai JWK.
- Kompromi private key penerima dapat membuka envelope lama yang masih tersimpan; skema ini tidak memberi forward secrecy terhadap kebocoran key penerima.
- Metadata tertentu, termasuk ukuran file, dapat terlihat.
- Belum ada streaming file besar, rotasi/pencabutan key, manajemen identitas, atau transfer jaringan antar pengguna.
- Format CLI dan web berbeda dan tidak interoperabel.
- Gunakan data dan key dummy. Jangan gunakan sistem ini untuk pemrosesan data rahasia sungguhan.

## 14. Project Credits


| Nama Anggota | NRP | Kontribusi |
|---|---|---|
| Oryza Qiara Ramadhani | 5027241084 | Implementasi CLI (`keygen`, `encrypt`, `_derive_key`) |
| Christiano Ronaldo | 5027241025 | Implementasi CLI (`decrypt`, validasi envelope) & pengujian |
| Erlinda Annisa Zahra | 5027241108 | Implementasi Web Demo (`web/app.js`, `web/server.js`) |
