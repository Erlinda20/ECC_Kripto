# Naskah Video Demo — ECC Secure Note

**Durasi target:** sekitar 4 menit 30 detik (maksimal 5 menit)

Ganti `[nomor kelompok]` sebelum merekam. Arahan di dalam kurung siku adalah aksi layar dan tidak perlu dibaca.

## Erlinda · 0:00–1:30

[Perlihatkan judul proyek dan halaman web Ruang Aman.]

Assalamualaikum. Kami dari kelompok [nomor kelompok], beranggotakan Erlinda, Oryza, dan Aldo. Proyek kami bernama **ECC Secure Note**, sebuah demo untuk mengenkripsi dan memulihkan file menggunakan Elliptic Curve Cryptography.

File digital dapat dibaca pihak lain jika dikirim tanpa perlindungan. Karena itu, kami memakai skema hibrida: ECC membantu menyepakati kunci, sedangkan AES mengenkripsi file. Demo berjalan di browser melalui server lokal; file yang dipilih tidak diunggah ke server.

[Klik **Generate key pair**, lalu unduh public key dan private key.]

Pada langkah pertama, penerima membuat pasangan kunci ECC P-256. Public key boleh diberikan kepada pengirim. Private key harus disimpan dengan aman karena diperlukan untuk membuka file.

## Oryza · 1:30–3:00

[Perlihatkan bagian alur kriptografi, lalu pilih file demo dan public key.]

Pada proses ECDH, pengirim membuat kunci sementara atau *ephemeral key*. Pengirim dan penerima menghitung shared secret dari private key masing-masing dan public key pasangannya. Hasilnya sama, meskipun private key tidak dikirim. Secara sederhana, perhitungannya dapat ditulis sebagai d-pengirim dikali Q-penerima sama dengan d-penerima dikali Q-pengirim.

ECDH tidak langsung mengenkripsi file. Shared secret diproses dengan HKDF-SHA-256 untuk menghasilkan kunci AES 256-bit. Selanjutnya, AES-GCM mengenkripsi isi file dan membuat tag autentikasi.

[Klik **Enkripsi file**. Tunjukkan envelope yang terunduh.]

Envelope berisi public key sementara, salt, nonce, dan ciphertext beserta tag. File asli dan private key tidak dimasukkan ke envelope. Untuk demo ini, kami memakai file contoh dan public key yang baru dibuat.

## Aldo · 3:00–4:30

[Pilih envelope dan private key pasangan, lalu klik **Dekripsi file**.]

Sekarang penerima memakai private key yang cocok untuk memperoleh shared secret yang sama, menurunkan kembali kunci AES, lalu memulihkan file. Hasil pemulihan diunduh oleh browser. Jika proses dekripsi berhasil, isi file hasil dapat dibandingkan dengan file contoh.

AES-GCM juga memeriksa tag autentikasi. Jika ciphertext atau header berubah, verifikasi seharusnya gagal dan file tidak berhasil dipulihkan. [Jika kelompok sudah menjalankan uji perubahan data, tampilkan hasil aktual di layar.]

Dari proyek ini, ECC digunakan untuk kesepakatan kunci ECDH, HKDF menurunkan kuncinya, dan AES-GCM melindungi file. Batasannya, demo ini belum membuktikan siapa pengirimnya. Public key penerima perlu diverifikasi melalui sumber tepercaya. Kesimpulannya, skema ini menunjukkan cara ECC bekerja bersama enkripsi simetris dalam pengiriman file. Terima kasih.

## Cek sebelum merekam

- Pastikan nama kelompok dan file demo sudah disiapkan.
- Coba alur generate key, enkripsi, dan dekripsi sebelum mulai merekam.
- Jika menampilkan uji modifikasi ciphertext, gunakan hasil yang benar-benar diperoleh kelompok.
- Pastikan durasi akhir tidak lebih dari 5 menit.
