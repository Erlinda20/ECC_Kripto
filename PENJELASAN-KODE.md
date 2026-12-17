# Naskah Penjelasan Kode — ECC Secure Note

Panduan terperinci untuk **seluruh source** ada di [`PENJELASAN-SELURUH-KODE.md`](PENJELASAN-SELURUH-KODE.md). File ini adalah naskah lisan ringkas untuk video; gunakan panduan lengkap untuk mempelajari setiap fungsi dan bagian kode.

**Durasi target:** sekitar 4 menit 45 detik. Ini naskah gabungan penjelasan kode dan demo CLI. Gunakan sebagai versi video tersendiri agar durasi seluruh video tetap di bawah 5 menit; jangan menambahkan durasi penuh `SCRIPT-VIDEO.md` sesudahnya.

Dokumen ini membahas implementasi Python di [`ecc_secure_note.py`](ecc_secure_note.py). Folder [`web/`](web/) adalah demo browser yang berdiri sendiri; kode dan format envelope-nya berbeda dari program Python.

## Erlinda · 0:00–1:35 — Parameter dan pembuatan kunci

**Tampilkan konstanta dan fungsi penurunan kunci. Lalu sorot `command_keygen` dan jalankan perintah berikut:**

```python
VERSION = 1
CURVE_NAME = "secp256r1"
HKDF_INFO = b"KriptoKirim file encryption v1"
SALT_SIZE = 16
NONCE_SIZE = 12

def _derive_key(shared_secret: bytes, salt: bytes) -> bytes:
    return HKDF(
        algorithm=hashes.SHA256(),
        length=32,
        salt=salt,
        info=HKDF_INFO,
    ).derive(shared_secret)
```

**Lalu tampilkan bagian inti `command_keygen`:**

```python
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
```

```bash
python3 ecc_secure_note.py keygen --private-key penerima_private.pem --public-key penerima_public.pem
```

**Naskah:**

“Saya Erlinda. Di bagian awal, program menetapkan kurva `secp256r1`, yang juga dikenal sebagai P-256. Salt dibuat sepanjang 16 byte dan nonce AES-GCM sepanjang 12 byte. Fungsi `_derive_key` memakai HKDF dengan SHA-256 untuk mengubah shared secret menjadi kunci 32 byte, atau 256 bit. Nilai `info` memberi konteks tujuan kunci.

Pada `command_keygen`, library membuat private key ECC secara acak. Public key dihitung dari pasangan tersebut. Keduanya disimpan dalam format PEM: private key memakai PKCS8 dan public key memakai SubjectPublicKeyInfo. Private key pada demo ini tidak dilindungi password, jadi file tersebut harus dijaga dan tidak boleh dibagikan.”

## Oryza · 1:35–3:10 — Proses enkripsi

**Sorot bagian inti `command_encrypt`, lalu jalankan perintah enkripsi:**

```python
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
```

**Kemudian tunjukkan field envelope:**

```python
envelope = {
    "version": VERSION,
    "curve": CURVE_NAME,
    "ephemeral_public_key": _b64encode(ephemeral_public_der),
    "salt": _b64encode(salt),
    "nonce": _b64encode(nonce),
    "ciphertext": _b64encode(ciphertext),
}
```

```bash
python3 ecc_secure_note.py encrypt --recipient-public penerima_public.pem --input pesan.txt --output pesan.ecc.json
```

**Naskah:**

“Saya Oryza. Sebelum bagian ini, program membaca dan memeriksa public key penerima agar memakai P-256. Untuk setiap file, pengirim membuat private key sementara yang baru. ECDH menggabungkan private key sementara pengirim dengan public key penerima untuk menghasilkan shared secret.

Penerima nanti bisa menghitung rahasia yang sama memakai private key miliknya dan public key sementara yang ikut disimpan di envelope. Program membuat salt dan nonce acak, lalu HKDF menurunkan kunci AES. AES-GCM mengenkripsi file. Public key sementara juga dipakai sebagai AAD, yaitu data yang tidak disandikan tetapi ikut diverifikasi. Envelope menyimpan parameter dan ciphertext dalam Base64; private key maupun shared secret tidak dimasukkan.”

## Aldo · 3:10–4:45 — Dekripsi, verifikasi, dan batasan

**Sorot bagian inti `command_decrypt`, lalu jalankan perintah dekripsi:**

```python
shared_secret = private_key.exchange(ec.ECDH(), ephemeral_public)
key = _derive_key(shared_secret, salt)
try:
    plaintext = AESGCM(key).decrypt(nonce, ciphertext, _aad(ephemeral_der))
except InvalidTag as exc:
    raise UserInputError(
        "Autentikasi gagal: kunci salah atau envelope/ciphertext telah diubah."
    ) from exc

_write_bytes(Path(args.output), plaintext, args.force)
```

```bash
python3 ecc_secure_note.py decrypt --private-key penerima_private.pem --input pesan.ecc.json --output pesan_dibuka.txt
```

**Jika waktu cukup, tunjukkan alur CLI di `main`:**

```python
args = parser.parse_args()
try:
    args.handler(args)
except UserInputError as exc:
    print(f"Error: {exc}", file=sys.stderr)
    return 1
```

**Naskah:**

“Saya Aldo. Saat dekripsi, penerima memakai private key-nya dan public key sementara dari envelope untuk menghitung shared secret yang sama. Program memeriksa versi dan kurva, membaca parameter Base64, menjalankan HKDF, lalu meminta AES-GCM memverifikasi tag dan memulihkan plaintext.

Jika kunci salah atau ciphertext berubah, verifikasi menghasilkan `InvalidTag`. Program melaporkan kegagalan dan tidak menulis plaintext. Fungsi `main` menghubungkan argumen CLI ke perintah yang dipilih dan menampilkan kesalahan input dengan rapi.

Batasannya, ECDH dan AES-GCM di sini belum membuktikan siapa pengirimnya, sehingga public key penerima perlu diverifikasi lewat kanal tepercaya. Skema ini juga tidak memberi forward secrecy: kebocoran private key penerima dapat membuka envelope lama. Jadi program ini adalah demo pembelajaran, bukan alat produksi. Terima kasih.”

## Catatan rekaman

- Siapkan file kecil bernama `pesan.txt`, pasangan kunci demo, dan terminal di root repo. Sesuaikan `python3` jika nama perintah Python di komputer berbeda.
- Tampilkan `ecc_secure_note.py` sesuai fungsi yang disebut: `command_keygen`, `command_encrypt`, `command_decrypt`, lalu `main` jika masih ada waktu.
- Jangan membaca semua kode baris demi baris; sorot potongan yang tercantum dan jelaskan alurnya.
- Jika menampilkan kegagalan dekripsi, gunakan hasil uji yang benar-benar dijalankan kelompok.
- Naskah ini mendemonstrasikan CLI Python. Web demo di folder `web/` dapat ditampilkan sebentar sebagai antarmuka tambahan, dengan menjaga total video tetap maksimal 5 menit.
