# Ruang Aman — Web Demo ECC

Aplikasi web lokal untuk menjelaskan dan mencoba ECDH P-256, HKDF-SHA-256, dan AES-256-GCM. Aplikasi ini berdiri sendiri di folder ini, terpisah dari starter project lain.

## Jalankan

Perlu Node.js 18 atau lebih baru. Dari terminal, masuk ke folder `ecc-secure-note-web`, lalu jalankan:

```powershell
node server.js
```

Buka alamat yang dicetak server, biasanya <http://127.0.0.1:8765>. Biarkan terminal tetap terbuka. Untuk menghentikan server tekan `Ctrl+C`.

Jangan membuka `index.html` langsung dari File Explorer. Web Crypto API memerlukan secure context seperti `localhost`.

## Demo di browser

1. Tekan **Generate key pair**, lalu unduh public key dan private key lewat tombol yang muncul. Public key tersimpan sebagai `ecc-public-key.json`; private key sebagai `ecc-private-key.json`.
2. Di bagian enkripsi, pilih file uji kecil dan file public key tersebut, lalu tekan **Enkripsi file**.
3. Di bagian pemulihan, pilih envelope hasil enkripsi dan file private key yang cocok, lalu tekan **Dekripsi file**.
4. Ulangi dengan private key lain atau ubah satu karakter di envelope. Dekripsi diharapkan gagal karena kunci tidak cocok atau tag AES-GCM tidak valid.

Gunakan file demonstrasi dan kunci baru. Jangan gunakan private key penting atau file rahasia sungguhan.

## Skema

- Penerima membuat pasangan kunci ECDH P-256 dan memberikan public key ke pengirim.
- Pengirim membuat ephemeral key pair, lalu ECDH menghasilkan shared secret yang sama dengan milik penerima.
- HKDF-SHA-256 menggunakan salt acak dan label konteks untuk menurunkan kunci AES-256.
- AES-256-GCM mengenkripsi file dan mengautentikasi envelope header sebagai AAD.
- Envelope JSON menyimpan ephemeral public key, salt, nonce, nama file, tipe konten, dan ciphertext beserta tag GCM.

## Privasi dan batasan

Operasi kriptografi dijalankan oleh Web Crypto API di browser. Server kecil di `server.js` hanya menyajikan HTML, CSS, dan JavaScript pada loopback `127.0.0.1`; file yang dipilih tidak dikirim ke server. Aplikasi tidak memerlukan internet.

Demo ini belum mengautentikasi identitas pengirim. Public key penerima harus diverifikasi melalui kanal tepercaya. Aplikasi ini untuk pembelajaran, bukan penggunaan produksi. Gunakan file maksimal 50 MB untuk demo browser. Menjaga private key dan menghapus file unduhan sensitif tetap menjadi tanggung jawab pengguna.
