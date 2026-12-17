// Minimal self-contained A4 PDF writer for the ECC final-project report.
const fs = require('node:fs');
const path = require('node:path');

const W = 595.28, H = 841.89, M = 54;
const pages = [
  {cover:true,title:'ECC Secure Note',subtitle:'Laporan Final Project Kriptografi | Enkripsi File dengan ECDH P-256',blocks:[
    ['body','Disusun sebagai laporan akademik proyek penerapan Elliptic Curve Cryptography untuk perlindungan file. Skema menggabungkan ECDH sebagai inti pembentukan kunci, HKDF-SHA-256 untuk derivasi kunci, dan AES-256-GCM untuk enkripsi terautentikasi.'],
    ['h2','Identitas'],['body','Kelompok: ______________________________________________'],['body','Anggota dan NRP: ________________________________________'],['body','_________________________________________________________'],['body','_________________________________________________________'],['body','Dosen / kelas: __________________________________________'],['body','Tanggal: _______________________________________________'],['note','Lengkapi identitas kelompok sebelum pengumpulan.'],['h2','Abstrak'],
    ['body','ECC Secure Note adalah prototipe pengiriman file rahasia. Penerima membuat public key dan private key pada kurva P-256. Pengirim membuat kunci sementara, memperoleh shared secret dengan ECDH, menurunkan kunci AES melalui HKDF-SHA-256, kemudian mengenkripsi file memakai AES-256-GCM. Penerima menggunakan private key yang sesuai untuk memperoleh kunci dan memulihkan file. Tag GCM mendeteksi ciphertext atau data autentikasi yang berubah. Repository menyediakan CLI Python dan demo browser lokal; format kedua implementasi berbeda. Uji protokol Web Crypto pada Node.js menunjukkan shared secret kedua pihak cocok, plaintext pulih, serta ciphertext berubah dan kunci salah ditolak. Pengujian end-to-end pada UI browser dan CLI masih perlu dilakukan oleh kelompok.'],
    ['body','Kata kunci: ECC, ECDH, P-256, HKDF, AES-GCM, enkripsi file.']
  ]},
  {title:'Daftar Isi dan Ringkasan Proyek',blocks:[
    ['h2','Susunan Laporan'],['num','1. Pendahuluan: latar belakang, rumusan masalah, tujuan, manfaat, ruang lingkup.'],['num','2. Dasar Teori: ECC, ECDH, HKDF, AES-GCM, serta kriptografi hibrida.'],['num','3. Analisis Kebutuhan dan Metodologi.'],['num','4. Desain Sistem dan Format Envelope.'],['num','5. Implementasi CLI dan Demo Browser.'],['num','6. Analisis Keamanan dan Batasan.'],['num','7. Pengujian dan Hasil.'],['num','8. Kesimpulan dan Pengembangan Lanjutan.'],['num','Lampiran: langkah demo, contoh perintah, dan daftar pemeriksaan pengumpulan.'],
    ['h2','Ringkasan Proyek'],['row','Masalah | File memerlukan perlindungan kerahasiaan dan integritas; kunci simetris tidak semestinya dikirim begitu saja.'],['row','Solusi | ECDH membentuk shared secret; HKDF menurunkannya menjadi kunci; AES-GCM mengenkripsi file dan mengautentikasi data.'],['row','Pengguna | Penerima membuat serta menjaga pasangan kunci; pengirim memakai public key penerima.'],['row','Keluaran | Envelope terenkripsi yang dapat dibuka oleh pemilik private key penerima yang cocok.'],['note','ECC adalah inti pembentukan kunci. AES dipakai untuk mengenkripsi isi file secara efisien.']
  ]},
  {title:'1. Pendahuluan',blocks:[
    ['h2','1.1 Latar Belakang'],['body','File yang dipertukarkan melalui media digital berisiko dibaca atau diubah pihak yang tidak berwenang. Enkripsi simetris dapat melindungi file, tetapi pihak pengirim dan penerima perlu memiliki kunci yang sama. Mengirim kunci simetris melalui kanal yang tidak aman dapat membocorkan perlindungan tersebut.'],['body','Elliptic Curve Cryptography (ECC) menyediakan operasi kunci publik dengan kurva eliptik. Salah satu penggunaannya adalah Elliptic Curve Diffie-Hellman (ECDH), yaitu kesepakatan kunci yang membuat dua pihak memperoleh shared secret tanpa mengirimkan private key. Proyek ini menerapkan ECDH untuk menurunkan kunci enkripsi file secara hibrida.'],['body','ECDH sendiri bukan algoritma enkripsi file dan tidak membuktikan identitas pemilik public key. Karena itu, shared secret diproses memakai HKDF dan file dilindungi dengan AES-GCM, sementara identitas public key perlu diverifikasi secara terpisah.'],
    ['h2','1.2 Rumusan Masalah'],['num','Bagaimana dua pihak menyepakati kunci enkripsi tanpa mengirim private key atau kunci simetris secara langsung?'],['num','Bagaimana memastikan perubahan ciphertext terdeteksi saat file dibuka?'],['num','Apa batas keamanan ECDH jika public key penerima belum diverifikasi?'],
    ['h2','1.3 Tujuan'],['num','Mengimplementasikan ECDH P-256 sebagai inti pembentukan kunci.'],['num','Menggunakan HKDF-SHA-256 untuk derivasi kunci AES 256-bit.'],['num','Mengenkripsi dan mendekripsi file dengan AES-256-GCM.'],['num','Mendemonstrasikan penolakan ciphertext yang berubah atau penggunaan private key yang salah.']
  ]},
  {title:'1. Pendahuluan | Manfaat dan Ruang Lingkup',blocks:[
    ['h2','1.4 Manfaat'],['num','Menunjukkan hubungan antara ECC, key agreement, derivasi kunci, dan enkripsi simetris.'],['num','Memberi contoh pemakaian ECDH dalam aplikasi file transfer sederhana.'],['num','Membantu memahami autentikasi AEAD melalui kegagalan dekripsi ketika tag tidak valid.'],
    ['h2','1.5 Ruang Lingkup'],['num','Kurva yang digunakan adalah NIST P-256, dikenal juga sebagai secp256r1.'],['num','CLI Python menggunakan pustaka cryptography dan envelope JSON berisi data Base64.'],['num','Demo web lokal menggunakan Web Crypto API dan kunci berformat JSON JWK.'],['num','HKDF memakai SHA-256; AES-GCM memakai kunci 256-bit, nonce 12 byte, dan tag 128-bit.'],['num','Uji yang tersedia pada laporan ini meliputi uji protokol Web Crypto terpisah pada Node.js.'],['num','Uji end-to-end UI browser dan CLI Python dicatat sebagai belum dijalankan.'],
    ['h2','1.6 Asumsi dan Batas'],['body','Public key penerima diasumsikan telah diperoleh dengan benar dan private key penerima tetap rahasia. Sistem tidak menyediakan direktori identitas, sertifikat, verifikasi fingerprint otomatis, tanda tangan digital pengirim, rotasi kunci, pencabutan kunci, atau pemulihan private key. Prototipe ditujukan untuk pembelajaran, bukan pemakaian produksi.']
  ]},
  {title:'2. Dasar Teori | ECC dan ECDH',blocks:[
    ['h2','2.1 Elliptic Curve Cryptography'],['body','ECC menggunakan grup titik pada kurva eliptik di atas finite field. Bentuk umum kurva Weierstrass yang digunakan untuk menjelaskan P-256 adalah y^2 = x^3 + ax + b (mod p), dengan parameter kurva yang ditetapkan. Titik generator G menjadi basis pembentukan public key. Implementasi proyek tidak menghitung operasi titik sendiri; operasi dilakukan oleh pustaka kriptografi.'],['body','Private key berupa bilangan skalar d. Public key dihitung sebagai Q = dG, yaitu perkalian skalar titik generator. Menghitung Q dari d dan G dapat dilakukan secara efisien, sedangkan memperoleh d dari G dan Q dikenal sebagai elliptic curve discrete logarithm problem dan dianggap sulit untuk parameter yang sesuai.'],['note','Notasi: G adalah titik generator; d adalah private scalar; Q adalah public point yang dapat dibagikan.'],
    ['h2','2.2 ECDH'],['body','ECDH adalah protokol kesepakatan kunci. Penerima memiliki pasangan (d_R, Q_R), dengan Q_R = d_R G. Pengirim membuat pasangan sementara (d_E, Q_E), dengan Q_E = d_E G. Pengirim menghitung d_E Q_R, sedangkan penerima menghitung d_R Q_E.'],['equation','Pengirim: d_E Q_R = d_E d_R G'],['equation','Penerima: d_R Q_E = d_R d_E G'],['body','Karena perkalian skalar bersifat komutatif terhadap skalar, kedua sisi memperoleh titik bersama yang sama. API pertukaran kunci mengembalikan material shared secret yang kemudian diproses dengan KDF. Private key tidak dikirim.'],
    ['h2','2.3 Kunci Sementara'],['body','Pengirim membuat ephemeral key pair baru pada setiap operasi enkripsi. Ephemeral public key dimasukkan ke envelope agar penerima dapat menghitung ulang shared secret. Karena private key penerima tetap statis, kebocoran private key penerima di kemudian hari berpotensi membuka envelope lama yang tersimpan; desain ini tidak memberikan forward secrecy terhadap kompromi private key penerima.']
  ]},
  {title:'2. Dasar Teori | KDF dan AEAD',blocks:[
    ['h2','2.4 HKDF-SHA-256'],['body','Keluaran ECDH adalah shared secret untuk diproses lebih lanjut, bukan langsung dipakai sebagai kunci aplikasi. HKDF adalah konstruksi KDF berbasis HMAC yang memiliki tahap extract dan expand. Pada proyek ini, SHA-256, salt acak 16 byte, konteks info yang tetap, dan panjang keluaran 32 byte digunakan untuk menghasilkan kunci AES-256.'],['body','Salt bukan rahasia dan disimpan di envelope. Salt membantu derivasi kunci dan konteks info membedakan tujuan pemakaian material kunci. Kedua pihak harus memakai salt dan info yang sama agar hasil derivasi cocok.'],
    ['h2','2.5 AES-256-GCM'],['body','AES adalah algoritma enkripsi simetris. Mode GCM merupakan authenticated encryption with associated data (AEAD): plaintext dienkripsi dan tag autentikasi dihasilkan. Data tambahan (AAD) tidak dienkripsi, tetapi integritas dan autentikasinya diperiksa.'],['body','Pada dekripsi, tag diverifikasi sebelum plaintext dianggap sah. Perubahan ciphertext, nonce, AAD, atau kunci menyebabkan autentikasi gagal. Implementasi hanya menulis plaintext setelah dekripsi autentikasi berhasil.'],['row','Kunci AES | 32 byte atau 256 bit.'],['row','Nonce GCM | 12 byte atau 96 bit; tidak boleh dipakai ulang bersama kunci yang sama.'],['row','Tag GCM | 128 bit pada implementasi.'],
    ['h2','2.6 Kriptografi Hibrida'],['body','Kriptografi hibrida memakai skema kunci publik untuk menyepakati atau membungkus kunci, kemudian memakai enkripsi simetris untuk melindungi data berukuran besar. Proyek ini memakai ECDH untuk key agreement dan AES-GCM untuk enkripsi file. Ini bukan enkripsi langsung seluruh file dengan operasi ECC.']
  ]},
  {title:'3. Analisis Kebutuhan dan Metodologi',blocks:[
    ['h2','3.1 Kebutuhan Fungsional'],['num','Membuat pasangan kunci penerima pada kurva P-256.'],['num','Membaca dan memvalidasi public key penerima sebelum enkripsi.'],['num','Membuat ephemeral key pair serta shared secret untuk setiap enkripsi.'],['num','Menurunkan kunci AES melalui HKDF dan menghasilkan envelope.'],['num','Membaca envelope, memvalidasi field, menurunkan ulang kunci, dan mendekripsi.'],['num','Menolak input rusak, kunci yang salah, dan autentikasi GCM yang gagal.'],['num','Mencegah overwrite output tanpa instruksi force pada CLI.'],
    ['h2','3.2 Kebutuhan Nonfungsional'],['row','Keamanan | Menggunakan primitive kriptografi dari pustaka teruji dan nilai acak dari sumber kriptografis.'],['row','Portabilitas | CLI berjalan pada Python dengan dependensi cryptography; web demo berjalan pada browser modern dengan Web Crypto API.'],['row','Privasi demo web | File diproses pada browser; server lokal hanya menyajikan aset statis melalui loopback.'],['row','Keterpakaian | Perintah CLI dan antarmuka web memisahkan pembuatan kunci, enkripsi, dan dekripsi.'],
    ['h2','3.3 Metodologi'],['body','Pekerjaan disusun sebagai prototipe bertahap: (1) menetapkan kasus penggunaan dan asumsi keamanan; (2) memilih ECDH P-256, HKDF-SHA-256, dan AES-GCM; (3) mendesain envelope; (4) mengimplementasikan CLI dan demo browser; (5) menguji jalur normal serta penolakan autentikasi; dan (6) mencatat batasan.'],['note','Pengujian harus memakai hasil aktual. Pada laporan ini, uji protokol dicatat terpisah dari pengujian end-to-end aplikasi.']
  ]},
  {title:'4. Desain Sistem | Aktor dan Alur',blocks:[
    ['h2','4.1 Aktor'],['row','Penerima | Membuat key pair; menjaga private key; membagikan public key yang benar.'],['row','Pengirim | Memverifikasi public key penerima, membuat key pair sementara, dan mengirim envelope.'],['row','Pustaka kriptografi | Menjalankan key generation, ECDH, HKDF, dan AES-GCM.'],
    ['h2','4.2 Alur Kunci Penerima'],['num','Penerima meminta pembuatan key pair ECC P-256 dari pustaka.'],['num','Private key disimpan lokal dalam PEM (CLI) atau diekspor sebagai JWK (demo web).'],['num','Public key diberikan ke pengirim. Identitas public key semestinya diverifikasi melalui kanal terpisah.'],
    ['h2','4.3 Alur Enkripsi'],['num','Pengirim membaca public key penerima dan memeriksa jenis kunci serta kurva.'],['num','Pengirim membaca file plaintext dan membuat ephemeral key pair baru.'],['num','Pengirim menghitung ECDH; menghasilkan salt acak dan nonce acak.'],['num','HKDF menghasilkan kunci AES 256-bit; AES-GCM mengenkripsi plaintext.'],['num','Pengirim mengemas parameter publik, metadata, dan ciphertext ke dalam envelope JSON.'],
    ['h2','4.4 Alur Dekripsi'],['num','Penerima membaca private key dan envelope, memeriksa versi, kurva, serta panjang parameter.'],['num','Penerima mengimpor ephemeral public key dan menghitung ECDH.'],['num','HKDF menghasilkan kunci yang sama; AES-GCM memverifikasi tag dan mendekripsi.'],['num','Output ditulis hanya setelah autentikasi berhasil; kegagalan berhenti tanpa plaintext.']
  ]},
  {title:'4. Desain Sistem | Envelope dan Komponen',blocks:[
    ['h2','4.5 Format Envelope CLI'],['row','version | Versi format, saat ini bernilai 1.'],['row','curve | Nama kurva secp256r1.'],['row','ephemeral_public_key | Public key sementara DER, dikodekan Base64.'],['row','salt | Salt HKDF 16 byte, dikodekan Base64.'],['row','nonce | Nonce AES-GCM 12 byte, dikodekan Base64.'],['row','ciphertext | Ciphertext dan tag autentikasi GCM, dikodekan Base64.'],['body','AAD pada CLI mengikat prefix protokol dan DER ephemeral public key. Versi dan nama kurva diperiksa sebelum dekripsi.'],
    ['h2','4.6 Format Envelope Web'],['body','Demo browser menyimpan label format, versi, kurva, KDF, cipher, ephemeral public key JWK, salt, nonce, nama file, tipe konten, dan ciphertext beserta tag. Header envelope dipakai sebagai AAD AES-GCM.'],['note','Kunci PEM CLI dan kunci JWK web berbeda format; envelope dari satu implementasi tidak dapat langsung dibuka oleh implementasi lain.'],
    ['h2','4.7 Arsitektur Komponen'],['flow','CLI: argparse -> key loader -> ECDH -> HKDF -> AES-GCM -> envelope/file'],['flow','Web: browser UI -> Web Crypto API -> envelope download / plaintext download'],['body','Server web menggunakan Node.js HTTP server sederhana yang bind ke 127.0.0.1 dan hanya menyajikan file statis yang terdaftar. Server tidak menerima upload file pada endpoint aplikasi.'],
    ['h2','4.8 Penanganan Kesalahan'],['body','CLI memeriksa format dan kurva kunci, JSON, field Base64, panjang salt dan nonce, serta versi envelope. InvalidTag diubah menjadi pesan autentikasi gagal. Penulisan file memakai kebijakan tidak overwrite secara default. UI web menampilkan pesan gagal saat operasi Web Crypto melempar kesalahan.']
  ]},
  {title:'5. Implementasi CLI Python',blocks:[
    ['h2','5.1 Pembuatan Kunci'],['body','Perintah keygen membuat private key dengan ec.generate_private_key(SECP256R1()). Private key diserialisasi ke PEM PKCS8 tanpa password; public key ke PEM SubjectPublicKeyInfo. Path public dan private harus berbeda. Program memeriksa konflik file dan meminta --force untuk menimpa.'],['h2','5.2 Enkripsi'],['body','Perintah encrypt memvalidasi public key sebagai EllipticCurvePublicKey pada SECP256R1, membaca plaintext, membuat ephemeral key, lalu menjalankan exchange(ECDH(), recipient_public). Salt dibuat 16 byte dan nonce 12 byte dengan os.urandom. Kunci 32 byte diturunkan melalui HKDF SHA-256. AESGCM.encrypt menghasilkan ciphertext dan tag.'],['body','Envelope ditulis sebagai JSON UTF-8 dengan nilai biner Base64. Fungsi AAD menggabungkan prefix versi protokol dengan ephemeral public key DER.'],['h2','5.3 Dekripsi'],['body','Perintah decrypt memeriksa private key P-256, memuat JSON, memvalidasi version dan curve, mendekode Base64, memeriksa panjang salt dan nonce, serta memuat ephemeral public key DER. ECDH dan HKDF dijalankan ulang. Jika AES-GCM menolak tag, pesan kesalahan diberikan dan plaintext tidak ditulis.'],['h2','5.4 Antarmuka CLI'],['flow','keygen  |  encrypt  |  decrypt'],['body','Argumen CLI menjelaskan file input/output, key penerima, dan opsi --force. Error input yang diharapkan ditampilkan ke stderr dengan exit status gagal. File output tidak ditimpa tanpa pilihan force.'],['note','Private key demo tersimpan tanpa enkripsi password. Gunakan key dummy untuk presentasi dan jangan commit private key ke repository.']
  ]},
  {title:'5. Implementasi Demo Browser',blocks:[
    ['h2','5.5 Antarmuka dan Operasi Browser'],['body','Demo web memiliki tiga langkah: membuat pasangan kunci, mengenkripsi file untuk public key penerima, lalu memulihkan envelope dengan private key yang cocok. Web Crypto API menghasilkan ECDH P-256 key pair dan mengekspor JWK. Operasi file berjalan di browser, sementara server lokal hanya mengirim aset.'],['body','Saat enkripsi, file dibaca oleh browser, public JWK diimpor, ephemeral ECDH key pair dibuat, dan deriveBits menghasilkan secret. Secret diimpor sebagai material HKDF. HKDF-SHA-256 menggunakan salt acak 16 byte dan info tetap untuk menghasilkan AES-GCM 256-bit key.'],['body','Nama file dan tipe konten disanitasi dan dimasukkan ke header envelope. Header, salt, nonce, kurva, label algoritma, serta ephemeral public key masuk sebagai AAD. File terenkripsi dan tag disimpan sebagai Base64 dalam envelope JSON.'],['body','Saat dekripsi, private JWK dan ephemeral JWK diimpor. Browser menghitung ulang shared secret dan kunci AES, memverifikasi AAD dan tag, kemudian mengunduh plaintext. Batas demo web adalah ukuran input 50 MB.'],
    ['h2','5.6 Server Lokal'],['body','server.js menggunakan Node.js HTTP module, bind ke 127.0.0.1, dan memetakan beberapa path aset yang diizinkan. Response menetapkan header no-store, nosniff, no-referrer, dan Content-Security-Policy. Server tidak menerima file atau mengirim isi file yang dipilih ke jaringan.'],['note','Aplikasi perlu dibuka melalui localhost agar Web Crypto API tersedia sebagai secure context. Server lokal bukan layanan publik dan demo tidak memerlukan internet.'],
    ['h2','5.7 Perbedaan Kedua Implementasi'],['row','CLI | Python, cryptography, PEM, DER untuk ephemeral key, envelope JSON versi 1.'],['row','Web | JavaScript, Web Crypto API, JWK, envelope JSON dengan label format dan metadata file.'],['body','Keduanya menerapkan prinsip kriptografi yang sama, tetapi detail encoding, AAD, format kunci, dan struktur envelope berbeda. Karena itu file kunci/envelope tidak interoperabel.']
  ]},
  {title:'6. Analisis Keamanan',blocks:[
    ['h2','6.1 Aset dan Ancaman'],['row','Aset | Isi plaintext, private key penerima, shared secret, kunci AES, dan integritas envelope.'],['row','Ancaman | Penyadapan file, perubahan ciphertext, kunci penerima yang diganti, kebocoran private key, input envelope rusak.'],['row','Kontrol | ECDH, HKDF, AES-GCM, validasi parameter, autentikasi tag, dan verifikasi public key di luar aplikasi.'],
    ['h2','6.2 Kerahasiaan dan Integritas'],['body','Kerahasiaan bergantung pada kekuatan ECDH P-256, algoritma pustaka, keamanan private key, dan verifikasi public key. AES-GCM memberikan kerahasiaan serta deteksi perubahan ciphertext dan AAD. Kunci salah atau perubahan data akan menyebabkan verifikasi gagal.'],['body','Salt, nonce, dan ephemeral key dihasilkan ulang per enkripsi. Nonce GCM wajib unik untuk setiap kunci; penggunaan ephemeral key baru dan derivasi dengan salt baru mengurangi kemungkinan nonce digunakan ulang dengan kunci yang sama.'],
    ['h2','6.3 Autentikasi Kunci dan Risiko MITM'],['body','ECDH tidak dengan sendirinya memverifikasi identitas pemilik public key. Penyerang aktif dapat mengganti public key penerima sebelum pengirim mengenkripsi. Pengirim harus memverifikasi fingerprint public key melalui kanal lain yang dipercaya.'],
    ['h2','6.4 Identitas Pengirim dan Non-Repudiasi'],['body','Siapa pun dengan public key penerima dapat membuat ciphertext yang valid. Envelope tidak membuktikan siapa pengirimnya, sehingga skema tidak menyediakan tanda tangan digital atau non-repudiasi. ECDSA dapat ditambahkan sebagai komponen terpisah apabila identitas pengirim perlu diverifikasi.'],
    ['h2','6.5 Pengelolaan Kunci, Metadata, dan Batasan'],['body','Private key CLI tidak dienkripsi dengan password; private JWK web dapat diunduh sebagai file. Kebocoran private key penerima dapat membuka envelope lama karena ephemeral public key disimpan di envelope dan private key penerima diperlukan untuk menghitung shared secret. Ukuran file serta sebagian metadata masih terlihat. Aplikasi tidak menyediakan streaming, pencabutan, rotasi, backup aman, atau manajemen identitas.'],['note','Kesimpulan: rancangan sesuai untuk demonstrasi pembelajaran. Jangan gunakan private key penting atau file rahasia tanpa sistem kustodi dan autentikasi yang memadai.']
  ]},
  {title:'7. Pengujian | Metode dan Hasil',blocks:[
    ['h2','7.1 Strategi Pengujian'],['body','Uji protokol dijalankan dengan node:crypto Web Crypto pada Node.js v24.14.0. Skenario membentuk dua pihak ECDH P-256, membandingkan shared secret, menurunkan kunci dengan HKDF-SHA-256, menguji enkripsi-dekripsi AES-GCM, mengubah ciphertext, dan memakai private key yang salah.'],['note','Uji ini mereproduksi alur primitive kriptografi yang dipakai demo web; ini bukan pengujian source UI atau CLI secara end-to-end.'],
    ['row','Kesepakatan kunci ECDH | LULUS - shared secret yang dihitung dua pihak cocok.'],['row','Round-trip | LULUS - plaintext hasil dekripsi identik dengan input uji.'],['row','Perubahan ciphertext satu bit | LULUS - AES-GCM menolak dekripsi.'],['row','Private key pihak lain | LULUS - autentikasi AES-GCM gagal.'],['row','Uji UI browser | BELUM DIJALANKAN pada sesi penyusunan laporan.'],['row','Uji CLI Python | BELUM DIJALANKAN pada sesi penyusunan laporan; perlu dijalankan di lingkungan kelompok.'],
    ['h2','7.2 Lingkungan dan Data Uji'],['row','Runtime uji protokol | Node.js v24.14.0, node:crypto Web Crypto API.'],['row','Plaintext | Uji alur ECC: pesan rahasia.'],['row','Parameter | P-256, salt 16 byte, nonce 12 byte, HKDF SHA-256, AES-GCM tag 128-bit.'],
    ['h2','7.3 Kasus Uji End-to-End yang Perlu Dilakukan'],['num','Jalankan keygen, encrypt, dan decrypt; bandingkan hash/isi file asli dan hasil pulih.'],['num','Ubah satu karakter ciphertext pada envelope dan pastikan dekripsi gagal tanpa plaintext.'],['num','Coba private key penerima yang berbeda dan pastikan autentikasi gagal.'],['num','Hapus field atau rusak JSON/Base64 dan catat pesan error aktual.'],['num','Ulangi output ke path yang sudah ada tanpa --force dan pastikan overwrite ditolak.'],['note','Tabel status di atas membedakan hasil uji yang benar-benar dijalankan dari uji aplikasi yang masih perlu dilengkapi. Jangan menandai uji UI/CLI sebagai lulus sebelum dilakukan.']
  ]},
  {title:'8. Kesimpulan dan Pengembangan Lanjutan',blocks:[
    ['h2','8.1 Kesimpulan'],['body','ECC Secure Note menerapkan ECDH pada P-256 sebagai inti pembentukan kunci untuk enkripsi file. ECDH menghasilkan shared secret tanpa mengirim private key. HKDF-SHA-256 menurunkan secret menjadi kunci AES 256-bit, dan AES-GCM mengenkripsi file serta mendeteksi perubahan ciphertext dan AAD.'],['body','Uji primitive Web Crypto yang dijalankan menunjukkan kedua pihak memperoleh shared secret yang sama, plaintext dapat dipulihkan, dan ciphertext yang diubah serta private key yang salah ditolak. Pengujian UI browser dan CLI Python tetap harus dilakukan oleh kelompok sebelum hasil ini menjadi bukti uji end-to-end.'],
    ['h2','8.2 Pengembangan Lanjutan'],['num','Tambahkan fingerprint dan langkah verifikasi public key sebelum enkripsi.'],['num','Tambahkan ECDSA untuk tanda tangan digital pengirim jika autentikasi pengirim diperlukan.'],['num','Lindungi private key dengan enkripsi, OS keystore, atau hardware-backed storage.'],['num','Tambahkan streaming file, penanganan file besar, serta manajemen rotasi dan pencabutan kunci.'],['num','Samakan format envelope antara CLI dan web atau dokumentasikan pemisahan format secara eksplisit.'],['num','Tambahkan pengujian otomatis dan catatan hasil end-to-end yang dapat diulang.'],
    ['h2','Referensi Teknis'],['num','NIST SP 800-56A Rev. 3, Recommendation for Pair-Wise Key-Establishment Schemes Using Discrete Logarithm Cryptography.'],['num','NIST SP 800-38D, Recommendation for Block Cipher Modes of Operation: Galois/Counter Mode (GCM) and GMAC.'],['num','Dokumentasi pustaka Python cryptography: Elliptic Curve Key Exchange, HKDF, dan AESGCM.'],['num','W3C Web Cryptography API: ECDH, HKDF, dan AES-GCM.']
  ]},
  {title:'Lampiran A | Panduan Demo dan Perintah',blocks:[
    ['h2','A.1 Demo CLI Python'],['num','Buat virtual environment dan pasang dependensi dari requirements.txt.'],['flow','python ecc_secure_note.py keygen --private-key penerima_private.pem --public-key penerima_public.pem'],['flow','python ecc_secure_note.py encrypt --recipient-public penerima_public.pem --input pesan.txt --output pesan.ecc.json'],['flow','python ecc_secure_note.py decrypt --private-key penerima_private.pem --input pesan.ecc.json --output pesan_dibuka.txt'],['body','Bandingkan file asli dan hasil dekripsi. Tunjukkan bahwa envelope tidak berisi private key. Ubah ciphertext atau gunakan private key berbeda untuk menunjukkan autentikasi gagal.'],
    ['h2','A.2 Demo Browser'],['num','Masuk ke folder web dan jalankan node server.js. Buka alamat localhost yang dicetak server.'],['num','Generate key pair, unduh public key dan private key demo, lalu jaga private key.'],['num','Pilih file contoh dan public key untuk mengenkripsi; simpan envelope JSON hasil unduhan.'],['num','Pilih envelope dan private key yang cocok untuk dekripsi; bandingkan file hasil dengan file asli.'],['num','Ulangi dengan private key lain atau ubah ciphertext untuk menunjukkan penolakan autentikasi.'],
    ['h2','A.3 Daftar Pemeriksaan Sebelum Pengumpulan'],['row','Identitas | Isi kelompok, nama, NRP, kelas, dosen, tanggal.'],['row','Konsistensi | Gunakan nama proyek dan implementasi demo yang sama di laporan, README, dan video.'],['row','Pengujian | Jalankan UI/CLI end-to-end; catat OS, runtime, ukuran sampel, langkah, dan hasil aktual.'],['row','Presentasi | Jelaskan peran ECDH, HKDF, AES-GCM, asumsi verifikasi public key, dan batasan.'],['row','Keamanan demo | Gunakan file/kunci dummy; jangan tampilkan atau membagikan private key sungguhan.']
  ]}
];

function ascii(s) {
  return String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
    .replace(/[–—−]/g,'-').replace(/[“”]/g,'"').replace(/[’‘]/g,"'")
    .replace(/→/g,'->').replace(/·/g,'|').replace(/[^\x20-\x7E]/g,'');
}
function wrap(s, max=91) {
  const words=ascii(s).split(/\s+/); const lines=[]; let line='';
  for(const word of words){ if(!line) line=word; else if((line+' '+word).length<=max) line+=' '+word; else {lines.push(line);line=word;} }
  if(line) lines.push(line); return lines;
}
function hex(s) { return Buffer.from(ascii(s),'ascii').toString('hex').toUpperCase(); }
function buildPage(page, n) {
  const streams=[]; let c=[]; let y=H-60; let subpage=0;
  const text=(s,x,yy,size=10,font='F1',color='0.12 0.20 0.29')=>{
    c.push(`${color} rg BT /${font} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${yy.toFixed(2)} Tm <${hex(s)}> Tj ET`);
  };
  const rect=(x,yy,w,h,fill)=>c.push(`${fill} rg ${x} ${yy} ${w} ${h} re f`);
  const footer=(number)=>c.push(`0.38 0.45 0.53 rg BT /F1 8 Tf 1 0 0 1 ${W-M-72} 28 Tm <${hex(`FP Kriptografi | ${number}`)}> Tj ET`);
  const beginContinuation=()=>{
    footer(n+streams.length); streams.push(c.join('\n')); c=[]; subpage++;
    text('KRIPTOGRAFI | ECC SECURE NOTE',M,H-34,8,'F2','0.07 0.48 0.43');
    c.push(`0.10 0.63 0.56 RG 1.8 w ${M} ${H-44} m ${W-M} ${H-44} l S`);
    y=H-75; text(`${page.title} (lanjutan)`,M,y,16,'F2','0.06 0.16 0.26'); y-=30;
  };
  if(page.cover && subpage===0){
    rect(0,H-190,W,190,'0.06 0.16 0.26');
    text('FINAL PROJECT | MATA KULIAH KRIPTOGRAFI',M,H-78,10,'F2','0.50 0.88 0.80');
    text(page.title,M,H-124,31,'F2','1 1 1');
    const lines=wrap(page.subtitle,62); lines.forEach((line,i)=>text(line,M,H-151-i*16,12,'F1','0.88 0.93 0.97'));
    y=H-222;
  } else {
    text('KRIPTOGRAFI | ECC SECURE NOTE',M,H-34,8,'F2','0.07 0.48 0.43');
    c.push(`0.10 0.63 0.56 RG 1.8 w ${M} ${H-44} m ${W-M} ${H-44} l S`);
    y=H-75;
  }
  if(!page.cover){ text(page.title,M,y,18,'F2','0.06 0.16 0.26'); y-=31; }
  for(const [kind,content] of page.blocks){
    let reserve=32;
    if(kind==='h2') reserve=31;
    else if(kind==='equation'||kind==='flow'||kind==='callout'||kind==='note') reserve=wrap(content,kind==='flow'?72:86).length*14+27;
    else if(kind==='row') reserve=wrap(content,87).length*13+16;
    else reserve=wrap(content,kind==='num'?84:94).length*14+6;
    if(y-reserve<78) beginContinuation();
    if(kind==='h2'){
      y-=3; text(content,M,y,13,'F2','0.06 0.16 0.26'); y-=8;
      c.push(`0.10 0.63 0.56 RG 1 w ${M} ${y} m ${W-M} ${y} l S`); y-=16;
    } else if(kind==='equation' || kind==='flow' || kind==='callout' || kind==='note'){
      const lines=wrap(content,kind==='flow'?72:86), h=lines.length*14+15;
      const fill=kind==='note'?'0.94 0.97 0.98':'0.91 0.97 0.95'; rect(M,y-h,W-2*M,h,fill);
      rect(M,y-h,3,h,'0.10 0.63 0.56');
      lines.forEach((line,i)=>text(line,M+12,y-18-i*14,kind==='equation'?11:9.5,kind==='equation'||kind==='flow'?'F2':'F1',kind==='note'?'0.32 0.39 0.46':'0.05 0.40 0.36'));
      y-=h+12;
    } else if(kind==='row'){
      const lines=wrap(content,87), h=lines.length*13+11; rect(M,y-h,W-2*M,h,'0.95 0.97 0.98');
      lines.forEach((line,i)=>text(line,M+8,y-17-i*13,9.2,i===0?'F2':'F1')); y-=h+5;
    } else {
      const isNum=kind==='num'; const lines=wrap(content,isNum?84:94);
      lines.forEach((line,i)=>{ text((isNum&&i===0?'• ':'')+line,M+(isNum?8:0),y,10,'F1'); y-=14; }); y-=6;
    }
  }
  footer(n+streams.length); streams.push(c.join('\n'));
  return streams;
}

const objs=[];
const add=s=>{objs.push(Buffer.isBuffer(s)?s:Buffer.from(s,'binary'));return objs.length;};
add('<< /Type /Catalog /Pages 2 0 R >>');
add(''); // pages tree patched later
const helv=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
const bold=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
const pageRefs=[]; let physicalPage=0;
pages.forEach((p,i)=>{
  const streams=buildPage(p,physicalPage+1);
  streams.forEach(stream=>{
  physicalPage++;
  const streamBuf=Buffer.from(stream,'ascii');
  const contentRef=add(Buffer.concat([Buffer.from(`<< /Length ${streamBuf.length} >>\nstream\n`,'ascii'),streamBuf,Buffer.from('\nendstream','ascii')]));
  const pageRef=add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${helv} 0 R /F2 ${bold} 0 R >> >> /Contents ${contentRef} 0 R >>`);
  pageRefs.push(pageRef);
  });
});
objs[1]=Buffer.from(`<< /Type /Pages /Kids [${pageRefs.map(r=>`${r} 0 R`).join(' ')}] /Count ${pageRefs.length} >>`,'binary');
const header=Buffer.from('%PDF-1.4\n%PDFGEN\n','ascii'); let out=header; const offsets=[0];
objs.forEach((o,i)=>{offsets.push(out.length);out=Buffer.concat([out,Buffer.from(`${i+1} 0 obj\n`,'ascii'),o,Buffer.from('\nendobj\n','ascii')]);});
const xref=out.length; out=Buffer.concat([out,Buffer.from(`xref\n0 ${objs.length+1}\n0000000000 65535 f \n`,'ascii')]);
for(let i=1;i<offsets.length;i++) out=Buffer.concat([out,Buffer.from(`${String(offsets[i]).padStart(10,'0')} 00000 n \n`,'ascii')]);
out=Buffer.concat([out,Buffer.from(`trailer\n<< /Size ${objs.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`,'ascii')]);
const target=path.join(__dirname,'Laporan-FP-Kriptografi-ECC.pdf'); fs.writeFileSync(target,out); console.log(`${target} (${out.length} bytes; ${pages.length} pages)`);
