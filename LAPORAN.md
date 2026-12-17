# Laporan Final Project Kriptografi

## Identitas

- Mata kuliah: Kriptografi
- Judul: KriptoKirim — Enkripsi File dengan ECDH
- Kelompok: **[isi nomor kelompok]**
- Anggota: **[isi nama dan NRP seluruh anggota]**
- Repository: **[isi tautan repository]**

## 1. Latar belakang

Pertukaran file melalui media digital berisiko dibaca atau diubah oleh pihak yang tidak berwenang. KriptoKirim menunjukkan cara menggunakan Elliptic Curve Cryptography (ECC) untuk membentuk rahasia bersama antara pengirim dan penerima tanpa mengirimkan kunci simetris melalui kanal komunikasi. Rahasia tersebut diturunkan menjadi kunci enkripsi file.

## 2. Skema ECC dan algoritma

Proyek memakai ECDH pada kurva P-256 (secp256r1). Penerima memiliki private scalar `d_R` dan public point `Q_R = d_R G`. Pengirim membuat pasangan sementara `(d_E, Q_E)`. Pengirim menghitung `d_E Q_R`, sedangkan penerima menghitung `d_R Q_E`; hasilnya sama karena keduanya adalah `d_E d_R G`.

Rahasia ECDH diproses HKDF-SHA-256 dengan salt 16 byte untuk menghasilkan kunci AES 256-bit. AES-GCM memakai nonce 12 byte untuk kerahasiaan, integritas, dan autentikasi ciphertext. Library `cryptography` melakukan operasi kurva dan primitif kriptografi; proyek ini tidak menulis sendiri aritmetika titik kurva.

## 3. Desain sistem

1. Penerima menjalankan `keygen`; private key disimpan lokal dan public key dibagikan.
2. Pengirim membuat kunci ECDH sementara, menghitung shared secret, menurunkan kunci AES, lalu mengenkripsi input.
3. Pengirim mengirim envelope JSON. Envelope memuat versi, nama kurva, public key sementara, salt, nonce, dan ciphertext.
4. Penerima membaca envelope dengan private key-nya, menghitung shared secret yang sama, dan memverifikasi tag AES-GCM sebelum menyimpan plaintext.

Associated data mengikat public key sementara ke autentikasi AES-GCM. Detail penggunaan ada di [README.md](README.md).

## 4. Analisis keamanan

- **Kerahasiaan:** hanya pemilik private key yang sesuai seharusnya dapat menghitung shared secret dari public key sementara.
- **Integritas:** perubahan ciphertext, nonce, atau public key sementara menyebabkan verifikasi GCM gagal.
- **Risiko autentikasi kunci:** ECDH tidak membuktikan identitas pemilik public key. Public key penerima harus diverifikasi melalui kanal tepercaya agar mencegah man-in-the-middle.
- **Pengelolaan private key:** implementasi demo menyimpan private key PEM tanpa password; file itu harus dijaga dengan baik.
- **Batasan:** tidak ada tanda tangan digital pengirim, rotasi/pencabutan kunci, penyamaran ukuran file, atau streaming file besar. Ini prototipe pembelajaran, bukan klaim implementasi siap produksi.

## 5. Pengujian dan hasil

Catat hasil nyata setelah menjalankan skenario berikut. Jangan mengisi status lulus sebelum mengujinya.

| Skenario | Langkah ringkas | Hasil aktual |
|---|---|---|
| Alur normal | keygen → encrypt → decrypt; bandingkan sumber dan hasil | [isi] |
| Ciphertext diubah | ubah karakter pada field ciphertext lalu decrypt | [isi] |
| Private key salah | decrypt envelope dengan kunci lain | [isi] |
| Envelope rusak | hapus field/ubah format JSON lalu decrypt | [isi] |
| Output sudah ada | ulangi proses ke path output yang sama tanpa `--force` | [isi] |

Lingkungan pengujian: OS **[isi]**, versi Python **[isi]**, versi `cryptography` **[isi]**, ukuran input **[isi]**.

## 6. Kesimpulan

KriptoKirim mendemonstrasikan ECDH sebagai inti pembentukan kunci, dengan HKDF untuk derivasi kunci dan AES-GCM untuk enkripsi file serta deteksi perubahan. Keamanan praktik tetap bergantung pada verifikasi public key dan perlindungan private key.

## Pembagian kontribusi

- **[Nama anggota]:** [kontribusi]
- **[Nama anggota]:** [kontribusi]
