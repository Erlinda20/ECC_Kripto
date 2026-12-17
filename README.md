# KriptoKirim — Enkripsi File dengan ECDH

> **Status:** proyek awal untuk Final Project Kriptografi. Ganti identitas kelompok dan lengkapi hasil pengujian sebelum dikumpulkan.

KriptoKirim adalah program command line untuk mengirim file secara rahasia kepada pemilik kunci ECC. Pengirim mengenkripsi dengan **ECDH P-256**, **HKDF-SHA-256**, dan **AES-256-GCM**. Penerima membuka file menggunakan private key miliknya. AES-GCM sekaligus memeriksa integritas dan autentikasi ciphertext.

> ECC adalah bagian inti: ECDH memakai operasi pada kurva eliptik untuk menghasilkan rahasia bersama. AES-GCM adalah enkripsi simetris yang menggunakan kunci turunan dari rahasia ECDH.

## Kebutuhan

- Python 3.10 atau lebih baru
- Paket `cryptography`

## Instalasi

Di terminal, dari folder repository:

```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
py -m pip install -r requirements.txt
```

Jika PowerShell menolak aktivasi environment, jalankan executable Python di `.venv\Scripts\python.exe` secara langsung.

## Cara menjalankan

### 1. Penerima membuat pasangan kunci

```powershell
py ecc_secure_note.py keygen --private-key penerima_private.pem --public-key penerima_public.pem
```

Penerima menjaga `penerima_private.pem` tetap rahasia dan membagikan `penerima_public.pem` kepada pengirim melalui saluran yang identitasnya sudah dipastikan.

### 2. Pengirim mengenkripsi file

```powershell
py ecc_secure_note.py encrypt --recipient-public penerima_public.pem --input pesan.txt --output pesan.ecc.json
```

File output adalah JSON berisi public key sementara, salt, nonce, dan ciphertext (yang mencakup tag autentikasi GCM).

### 3. Penerima mendekripsi file

```powershell
py ecc_secure_note.py decrypt --private-key penerima_private.pem --input pesan.ecc.json --output pesan_dibuka.txt
```

Program menolak menimpa file output yang sudah ada. Tambahkan `--force` untuk menggantinya dengan sengaja. `--force` juga tersedia pada `keygen`.

Lihat pilihan lengkap:

```powershell
py ecc_secure_note.py --help
py ecc_secure_note.py encrypt --help
```

## Cara kerja skema

1. Penerima membuat private scalar acak pada kurva NIST P-256. Public key dihitung dari scalar tersebut dan dibagikan.
2. Untuk setiap file, pengirim membuat pasangan kunci sementara yang baru. Pengirim menghitung ECDH dari private key sementara dan public key penerima.
3. Penerima dapat menghitung rahasia yang sama dari private key penerima dan public key sementara di envelope. Kesamaan ini mengikuti sifat pertukaran ECDH: `d_pengirim × Q_penerima = d_penerima × Q_pengirim`.
4. Output ECDH diproses oleh HKDF-SHA-256 dengan salt acak untuk menghasilkan kunci AES 256-bit. HKDF membuat material kunci yang sesuai untuk enkripsi dan memisahkannya dari output mentah ECDH.
5. AES-GCM mengenkripsi isi file dengan nonce acak 96-bit. Metadata protokol dan public key sementara dimasukkan sebagai associated data, sehingga perubahan metadata maupun ciphertext akan membuat autentikasi gagal.
6. Penerima memuat private key-nya, menghitung rahasia bersama, menjalankan HKDF yang sama, lalu memverifikasi dan mendekripsi AES-GCM. Jika autentikasi gagal, plaintext tidak ditulis.

## Desain dan format envelope

```text
pengirim: ephemeral_private + recipient_public ──ECDH──> shared_secret
                                                       │
                                                 HKDF-SHA-256
                                                       │
                                                 AES-256-GCM
                                                       │
                          {version, curve, ephemeral_public, salt, nonce, ciphertext}

penerima: recipient_private + ephemeral_public ──ECDH──> shared_secret yang sama
```

Envelope JSON menggunakan field `version`, `curve`, `ephemeral_public_key`, `salt`, `nonce`, dan `ciphertext`, dengan data biner dikodekan Base64. Versi dan nama kurva diperiksa; public key sementara ikut menjadi associated data AES-GCM. File ini tidak memuat private key.

Implementasi ECC dilakukan oleh paket `cryptography` yang memakai backend kriptografi teruji. Source code mengorkestrasi pemanggilan ECDH dan tidak mengimplementasikan aritmetika titik kurva sendiri; pilihan ini menghindari implementasi kriptografi buatan sendiri yang rawan kesalahan.

## Analisis keamanan dan batasan

- ECDH sendiri hanya menyepakati rahasia, bukan mengenkripsi file atau membuktikan identitas lawan bicara. Identitas public key penerima harus diverifikasi di luar program (misalnya fingerprint melalui kanal terpisah), jika tidak serangan man-in-the-middle tetap mungkin.
- Private key contoh disimpan sebagai PEM tanpa password. Lindungi file dan perangkat; untuk penggunaan nyata, simpan private key dengan enkripsi/kustodi yang sesuai.
- Program ini ditujukan untuk demonstrasi kelas, bukan klaim siap produksi. Belum ada protokol rotasi/pencabutan kunci, perlindungan metadata ukuran file, streaming untuk file besar, atau manajemen identitas.
- Salt, nonce, dan kunci sementara dibuat ulang setiap enkripsi. Nonce GCM tidak boleh dipakai ulang dengan kunci yang sama; kunci AES di sini diturunkan baru dari pasangan ECDH sementara dan salt baru.
- AES-GCM memberi kerahasiaan dan deteksi perubahan ciphertext, tetapi bukan tanda tangan digital/non-repudiasi. Untuk membuktikan siapa pengirimnya, perlu skema tanda tangan seperti ECDSA dengan desain dan validasi identitas terpisah.
- Jangan mengirim private key. File terenkripsi masih mengungkap ukuran data dan metadata file di luar isi plaintext.

## Pengujian yang perlu dicatat untuk laporan

Jalankan skenario berikut dan isi tabel hasil pada [`LAPORAN.md`](LAPORAN.md):

1. Alur normal: buat kunci, enkripsi file teks/biner, dekripsi, lalu bandingkan file asli dan hasil dekripsi.
2. Integritas: ubah satu karakter pada nilai `ciphertext` di JSON dan pastikan dekripsi gagal tanpa menghasilkan plaintext.
3. Kunci salah: coba dekripsi envelope dengan private key pasangan lain dan pastikan gagal.
4. Input tidak valid: gunakan file envelope yang rusak atau field yang hilang; pastikan program berhenti dengan pesan kesalahan.
5. Coba output yang sudah ada untuk mengonfirmasi program menolak overwrite tanpa `--force`.

Jangan mencantumkan hasil seolah-olah sudah dilakukan. Catat sistem operasi, versi Python/paket, ukuran file, dan hasil aktual saat pengujian.

## Rencana video demo (maks. 5 menit)

- **0:00–0:30** — masalah dan tujuan: file rahasia untuk penerima.
- **0:30–1:15** — jelaskan ECDH, HKDF, dan AES-GCM secara ringkas dengan diagram di atas.
- **1:15–2:00** — tunjukkan pembuatan pasangan kunci dan perbedaan public/private key.
- **2:00–3:15** — enkripsi lalu dekripsi file; tunjukkan hasilnya cocok dengan sumber.
- **3:15–4:15** — ubah ciphertext atau gunakan kunci salah; tunjukkan autentikasi menolak.
- **4:15–5:00** — ringkas asumsi keamanan, keterbatasan, dan kontribusi anggota.

## Struktur repository

```text
ecc_secure_note.py   implementasi CLI
requirements.txt     dependensi
LAPORAN.md           draf laporan dan tempat mencatat hasil uji
README.md            panduan, desain, dan penjelasan kriptografi
```

## Sitasi teknis yang disarankan

- NIST SP 800-56A Rev. 3 — rekomendasi skema pembentukan kunci dengan discrete logarithm.
- NIST SP 800-38D — Galois/Counter Mode (GCM).
- Dokumentasi Python `cryptography` — EC key exchange, HKDF, dan AEAD.
