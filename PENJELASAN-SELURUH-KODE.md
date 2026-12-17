# Penjelasan Seluruh Kode `ecc_secure_note.py`

Dokumen ini membahas **semua bagian source Python**, dari import sampai titik masuk program. Kode demo utama ada di [`ecc_secure_note.py`](ecc_secure_note.py). Penjelasan dikelompokkan per fungsi supaya mudah dicocokkan dengan source; tidak ada fungsi yang dilewati.

> **Untuk video maksimal 5 menit:** gunakan naskah pembicara di bagian akhir. Panduan lengkap ini untuk belajar, latihan menjelaskan, dan menjawab pertanyaan dosen. Menjelaskan setiap baris secara rinci memang membutuhkan waktu lebih dari 5 menit.

## Gambaran alur keseluruhan

```text
Penerima: keygen → private key + public key
Pengirim: public key penerima + file
          → ephemeral ECDH → shared secret
          → HKDF-SHA-256 → kunci AES 256-bit
          → AES-256-GCM → envelope JSON
Penerima: private key + ephemeral public key dari envelope
          → ECDH → shared secret yang sama
          → HKDF → kunci AES yang sama
          → verifikasi tag + decrypt → file asli
```

ECDH adalah inti ECC proyek. ECDH menyepakati rahasia bersama; HKDF menurunkannya menjadi kunci; AES-GCM yang mengenkripsi file dan memeriksa integritasnya.

## 1. Docstring, anotasi, dan import

Source dimulai dengan:

```python
"""Encrypt and decrypt files using ephemeral ECDH (P-256) and AES-GCM."""
from __future__ import annotations
```

- Baris pertama adalah **docstring modul**: ringkasan fungsi file Python ini.
- `from __future__ import annotations` membuat anotasi tipe dievaluasi secara tertunda. Ini membantu penulisan type hint dan referensi tipe, tetapi tidak mengubah algoritma kriptografinya.

Import program:

```python
import argparse
import base64
import binascii
import json
import os
import sys
from pathlib import Path

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
```

Fungsi setiap import:

- `argparse`: membaca subperintah dan opsi terminal seperti `keygen`, `encrypt`, dan `--output`.
- `base64`: mengubah bytes menjadi teks agar bisa masuk JSON, dan mengembalikannya saat dekripsi.
- `binascii`: menyediakan tipe error Base64 yang mungkin muncul saat decode.
- `json`: menyimpan envelope sebagai JSON dan membacanya kembali.
- `os`: menghasilkan salt/nonce acak dan membuka file dengan flag yang mengatur overwrite.
- `sys`: mengirim pesan error ke standard error (`stderr`).
- `Path`: mengelola path file lintas operasi filesystem.
- `InvalidTag`: menandai kegagalan autentikasi AES-GCM, misalnya karena kunci salah atau data berubah.
- `hashes`: menyediakan SHA-256 untuk HKDF.
- `serialization`: membaca dan menulis kunci PEM/DER.
- `ec`: menyediakan kurva P-256 dan pertukaran kunci ECDH dari library `cryptography`.
- `AESGCM`: mengenkripsi dan mendekripsi bytes dengan AES-GCM.
- `HKDF`: menurunkan kunci dari shared secret ECDH.

Source memakai primitive kriptografi dari library yang sudah ada; program tidak menulis sendiri operasi titik kurva.

## 2. Konstanta protokol

```python
VERSION = 1
CURVE_NAME = "secp256r1"
HKDF_INFO = b"KriptoKirim file encryption v1"
AAD_PREFIX = b"KriptoKirim envelope v1\0"
SALT_SIZE = 16
NONCE_SIZE = 12
```

- `VERSION` menandai versi format envelope.
- `CURVE_NAME` adalah nama P-256/secp256r1 yang dicatat di JSON dan dicek saat membuka envelope.
- `HKDF_INFO` adalah label konteks HKDF agar derivasi kunci terikat pada tujuan protokol ini.
- `AAD_PREFIX` adalah label tetap untuk data autentikasi tambahan (AAD). Byte `\0` menjadi pemisah pada akhir prefix.
- `SALT_SIZE = 16` berarti salt acak 16 byte.
- `NONCE_SIZE = 12` berarti nonce AES-GCM 12 byte atau 96 bit.

Konstanta membantu agar ukuran dan label yang sama dipakai konsisten di encrypt dan decrypt.

## 3. Error input yang diperkirakan

```python
class UserInputError(Exception):
    """An expected error caused by invalid input or file operations."""
```

`UserInputError` adalah jenis error khusus untuk kondisi yang bisa dijelaskan ke pengguna, seperti file tidak terbaca, format kunci salah, atau autentikasi gagal. Nantinya `main()` menangkap error ini agar program menampilkan pesan singkat alih-alih traceback panjang.

## 4. Helper Base64 dan AAD

```python
def _b64encode(value: bytes) -> str:
    return base64.b64encode(value).decode("ascii")
```

`value` berupa bytes. `base64.b64encode` menghasilkan bytes Base64, lalu `.decode("ascii")` mengubahnya menjadi teks ASCII yang bisa disimpan pada JSON. Fungsi mengembalikan string.

```python
def _b64decode(value: object, field: str) -> bytes:
    if not isinstance(value, str):
        raise UserInputError(f"Field '{field}' harus berupa string Base64.")
    try:
        return base64.b64decode(value, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise UserInputError(f"Field '{field}' bukan Base64 yang valid.") from exc
```

- Fungsi ini menerima `object` karena nilai dari JSON belum tentu string.
- `isinstance` memastikan tipe datanya string sebelum decode.
- `validate=True` menolak karakter yang bukan bagian dari Base64.
- Jika gagal, exception dari library diterjemahkan menjadi `UserInputError` dengan nama field yang jelas.
- `from exc` mempertahankan penyebab error asli untuk debugging.

```python
def _aad(ephemeral_public_der: bytes) -> bytes:
    return AAD_PREFIX + ephemeral_public_der
```

AAD adalah data yang **tidak dienkripsi**, tetapi diverifikasi oleh AES-GCM. Di proyek ini AAD terdiri dari prefix protokol dan encoding DER dari ephemeral public key. Saat dekripsi, nilai yang sama dibentuk ulang. Jika public key sementara berubah, verifikasi tag tidak cocok.

## 5. Derivasi kunci HKDF

```python
def _derive_key(shared_secret: bytes, salt: bytes) -> bytes:
    return HKDF(
        algorithm=hashes.SHA256(),
        length=32,
        salt=salt,
        info=HKDF_INFO,
    ).derive(shared_secret)
```

- Masukan pertama adalah shared secret mentah hasil ECDH; masukan kedua salt acak.
- HKDF memakai SHA-256 sebagai hash internal.
- `length=32` meminta 32 byte, sama dengan 256 bit.
- `info` membatasi konteks kunci untuk aplikasi ini.
- `.derive(shared_secret)` menghasilkan bytes kunci AES. HKDF bukan fungsi enkripsi; tugasnya menurunkan kunci yang sesuai dari secret ECDH.

Encrypt dan decrypt memanggil fungsi ini dengan shared secret dan salt yang sama, sehingga hasil kunci AES-nya sama.

## 6. Membaca dan memvalidasi kunci

### `_read_public_key`

```python
def _read_public_key(path: Path) -> ec.EllipticCurvePublicKey:
    try:
        key = serialization.load_pem_public_key(path.read_bytes())
    except (OSError, ValueError) as exc:
        raise UserInputError(f"Tidak dapat membaca public key: {path}") from exc
    if not isinstance(key, ec.EllipticCurvePublicKey) or not isinstance(
        key.curve, ec.SECP256R1
    ):
        raise UserInputError("Public key harus berupa ECC P-256 (secp256r1).")
    return key
```

1. `path.read_bytes()` membaca file PEM sebagai bytes.
2. `load_pem_public_key` meminta library mengurai format PEM menjadi objek public key.
3. Kesalahan file dan format ditangkap, lalu diubah menjadi pesan yang bisa dipahami.
4. `isinstance` pertama memastikan objek adalah public key ECC, bukan RSA atau tipe lain.
5. Pengecekan `key.curve` memastikan kurvanya P-256.
6. Jika kedua pemeriksaan lolos, objek kunci dikembalikan.

### `_read_private_key`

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

Fungsinya serupa dengan pembaca public key, tetapi memakai `load_pem_private_key`. `password=None` berarti source mengharapkan private key PEM tanpa password. Program lalu memastikan jenis dan kurvanya tepat sebelum mengembalikan objek private key.

## 7. Helper baca dan tulis file

### `_write_bytes`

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

- Membuat direktori induk jika belum ada.
- `O_WRONLY` membuka file untuk ditulis; `O_CREAT` membuat file jika belum ada.
- Tanpa `--force`, `O_EXCL` membuat operasi gagal jika file tujuan sudah ada, sehingga file tidak tertimpa tanpa sengaja.
- Dengan `--force`, `O_TRUNC` mengosongkan file yang ada sebelum menulis ulang.
- Mode `0o600` meminta permission baca/tulis hanya untuk pemilik pada sistem yang menerapkan permission Unix.
- `os.fdopen(..., "wb")` mengubah file descriptor menjadi objek file biner; `with` menutup file setelah selesai.
- Error pembuatan atau penulisan dibungkus menjadi pesan `UserInputError`.

### `_read_input`

```python
def _read_input(path: Path) -> bytes:
    try:
        return path.read_bytes()
    except OSError as exc:
        raise UserInputError(f"Tidak dapat membaca file: {path}: {exc}") from exc
```

Membaca seluruh isi file sebagai bytes dan mengubah masalah filesystem menjadi pesan yang konsisten. Karena seluruh file dimuat ke memori sekaligus, implementasi ini cocok untuk demo dan file ukuran wajar, bukan streaming file besar.

## 8. Perintah `keygen`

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

Urutan kerjanya:

1. Mengambil dua path dari argumen CLI dan mengubahnya menjadi `Path`.
2. `resolve()` membandingkan path absolut agar private dan public key tidak ditulis ke lokasi yang sama.
3. Tanpa `--force`, program lebih dulu menolak jika salah satu file tujuan sudah ada.
4. `generate_private_key(SECP256R1())` membangkitkan private key acak pada kurva P-256.
5. `private_bytes(...)` mengekspor private key dalam PEM/PKCS8 tanpa password.
6. `private_key.public_key()` memperoleh public key yang berpasangan; `public_bytes(...)` mengekspornya sebagai PEM/SubjectPublicKeyInfo.
7. `_write_bytes` menyimpan kedua file dan mengendalikan overwrite.
8. Dua `print` memberi konfirmasi dan mengingatkan bahwa private key harus dirahasiakan.

## 9. Perintah `encrypt`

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

Penjelasan menurut urutan eksekusi:

1. Membaca dan memvalidasi public key penerima serta membaca file plaintext.
2. Membuat **ephemeral private key** P-256 yang baru untuk setiap pemanggilan enkripsi.
3. Mengambil public key sementara dari ephemeral private key dan menyerialisasikannya dalam DER. DER dipakai sebagai bentuk bytes yang konsisten untuk envelope dan AAD.
4. `ephemeral_private.exchange(ec.ECDH(), recipient_public)` menghitung shared secret ECDH.
5. Salt dan nonce dibuat acak memakai `os.urandom`. Salt untuk HKDF; nonce untuk AES-GCM.
6. `_derive_key` menghasilkan kunci AES 32-byte dari shared secret dan salt.
7. `AESGCM(key).encrypt(nonce, plaintext, aad)` mengenkripsi plaintext dan mengautentikasi AAD. Nilai yang dikembalikan library berisi ciphertext beserta tag GCM.
8. Envelope JSON menyimpan versi, kurva, public key sementara, salt, nonce, dan ciphertext/tag. Bytes dikodekan Base64 agar representasinya aman untuk JSON.
9. `json.dumps(..., indent=2)` membuat JSON mudah dibaca; `encode("utf-8")` mengubahnya menjadi bytes.
10. `_write_bytes` menyimpan envelope. `print` mengonfirmasi lokasi hasil.

Private key sementara dan shared secret tidak disimpan ke envelope.

## 10. Perintah `decrypt`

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

Penjelasan menurut urutan eksekusi:

1. Membaca private key penerima dan envelope sebagai bytes.
2. `json.loads` mengurai JSON. Error encoding atau JSON rusak diterjemahkan menjadi `UserInputError`.
3. Program memastikan envelope berupa objek/dictionary, versinya didukung, dan kurvanya P-256.
4. Field Base64 dibaca satu per satu. Decoder memeriksa format Base64.
5. Salt dan nonce dicek panjangnya supaya sesuai protokol.
6. `load_der_public_key` mengurai ephemeral public key dari DER; program memastikan itu public key ECC P-256.
7. `private_key.exchange(ec.ECDH(), ephemeral_public)` menghitung shared secret di sisi penerima. Secara matematis, hasil ini sama dengan sisi pengirim: `d_penerima × Q_ephemeral = d_ephemeral × Q_penerima`.
8. HKDF dengan salt yang sama menurunkan kunci AES yang sama.
9. AES-GCM memverifikasi tag sambil mendekripsi. AAD dibentuk ulang dari prefix dan DER ephemeral public key.
10. Jika autentikasi gagal, `InvalidTag` menjadi pesan bahwa kunci salah atau data berubah. Penulisan file terjadi **setelah** dekripsi dan verifikasi sukses.
11. `_write_bytes` menyimpan plaintext hasil, lalu `print` memberi konfirmasi.

## 11. CLI: `build_parser`

```python
def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Enkripsi file dengan ECDH P-256, HKDF-SHA-256, dan AES-256-GCM."
    )
    commands = parser.add_subparsers(dest="command", required=True)
```

`ArgumentParser` membuat parser utama. `add_subparsers` membuat bentuk perintah seperti `keygen`, `encrypt`, dan `decrypt`; `required=True` membuat pengguna wajib memilih salah satunya.

Setiap subperintah lalu didaftarkan:

```python
keygen = commands.add_parser("keygen", help="buat pasangan kunci ECC penerima")
keygen.add_argument("--private-key", required=True, help="path output private key PEM")
keygen.add_argument("--public-key", required=True, help="path output public key PEM")
keygen.add_argument("--force", action="store_true", help="izinkan menimpa file yang ada")
keygen.set_defaults(handler=command_keygen)
```

- `add_parser` membuat subperintah bernama `keygen`.
- Setiap `add_argument` mendefinisikan opsi. `required=True` mewajibkan path key.
- `store_true` membuat `--force` bernilai `True` jika ditulis; jika tidak, nilainya `False`.
- `set_defaults(handler=...)` menyimpan fungsi yang akan dijalankan untuk subperintah itu.

Pola yang sama dipakai untuk `encrypt` dan `decrypt`:

- `encrypt` meminta `--recipient-public`, `--input`, dan `--output`; `--force` opsional; handler-nya `command_encrypt`.
- `decrypt` meminta `--private-key`, `--input`, dan `--output`; `--force` opsional; handler-nya `command_decrypt`.

```python
return parser
```

Parser yang sudah lengkap dikembalikan agar dapat digunakan oleh `main()`.

## 12. Titik masuk program: `main`

```python
def main() -> int:
    parser = build_parser()
    args = parser.parse_args()
    try:
        args.handler(args)
    except UserInputError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

- `build_parser()` menyiapkan aturan CLI.
- `parse_args()` membaca argumen yang diketik di terminal dan mengembalikan `Namespace`.
- `args.handler(args)` memanggil fungsi yang telah dipasangkan saat parser dibangun.
- Jika terjadi `UserInputError`, pesan dicetak ke `stderr` dan program mengembalikan kode gagal `1`.
- Jika berhasil, `main()` mengembalikan `0`.
- Kondisi `if __name__ == "__main__"` memastikan `main()` dijalankan saat file dipanggil langsung, bukan saat diimpor modul lain.
- `SystemExit` memakai nilai return sebagai exit code proses.

## 13. Pembagian belajar semua kode

Ini pembagian untuk memahami **seluruh source**, lebih rinci daripada naskah video:

- **Erlinda:** docstring, import, konstanta, `UserInputError`, helper Base64/AAD/HKDF, pembaca kunci, penulis/pembaca file, dan `command_keygen`.
- **Oryza:** seluruh `command_encrypt`; jelaskan urutan ephemeral ECDH, salt/nonce, HKDF, AES-GCM, AAD, dan envelope.
- **Aldo:** seluruh `command_decrypt`, validasi envelope, verifikasi tag, `build_parser`, `main`, dan batasan keamanan.

## 14. Naskah presentasi ringkas untuk video 5 menit

Gunakan ringkasan ini sambil menampilkan fungsi-fungsi di atas. Aksi layar masuk ke dalam durasi masing-masing bagian.

### Erlinda · kira-kira 0:00–1:35

“Saya Erlinda. Source dimulai dengan import library untuk CLI, JSON, file, serialisasi key, ECC, HKDF, dan AES-GCM. Konstanta menetapkan P-256, versi envelope, ukuran salt 16 byte, dan nonce 12 byte. Helper membaca key dan file, menangani Base64, serta membuat pesan error yang lebih jelas. Fungsi HKDF memakai SHA-256 untuk menurunkan 32 byte kunci AES dari shared secret. Di `command_keygen`, library membuat private key P-256, menurunkan public key pasangannya, lalu menyimpan keduanya dalam format PEM. Private key pada demo ini tanpa password, jadi harus dijaga rahasia.”

### Oryza · kira-kira 1:35–3:10

“Saya Oryza. Fungsi `command_encrypt` memuat dan memeriksa public key penerima, lalu membaca isi file. Program membuat ephemeral key baru untuk file ini saja. ECDH menggabungkan private key sementara pengirim dengan public key penerima untuk menghasilkan shared secret. Salt dan nonce acak kemudian dibuat, dan HKDF mengubah shared secret menjadi kunci AES. AES-GCM mengenkripsi file serta menghasilkan tag autentikasi. Public key sementara dipakai sebagai AAD, yaitu data yang tidak disandikan tetapi ikut diverifikasi. Terakhir, versi, kurva, public key sementara, salt, nonce, serta ciphertext dan tag disusun menjadi JSON dengan field biner dalam Base64.”

### Aldo · kira-kira 3:10–4:45

“Saya Aldo. Fungsi `command_decrypt` membaca private key penerima dan JSON, lalu memeriksa bentuk envelope, versi, kurva, panjang salt dan nonce, serta public key sementara. Penerima menghitung shared secret yang sama dengan private key-nya dan ephemeral public key dari envelope. HKDF menghasilkan kembali kunci AES. AES-GCM hanya memberikan plaintext jika tag autentikasi valid; jika kunci salah atau ciphertext berubah, program menangkap `InvalidTag` dan tidak menulis hasil. `build_parser` menghubungkan opsi terminal ke tiga handler, sedangkan `main` menjalankan handler dan mengatur kode error. Skema ini belum mengautentikasi pengirim, sehingga public key penerima harus diverifikasi lewat kanal tepercaya. Terima kasih.”

## 15. Pertanyaan dosen yang mungkin muncul

- **Apakah ECC langsung mengenkripsi file?** Tidak. ECDH menghasilkan shared secret; HKDF menurunkan kunci; AES-GCM mengenkripsi file.
- **Mengapa memakai ephemeral key?** Agar private key sementara dibuat baru untuk setiap enkripsi dan hanya public key sementaranya masuk envelope.
- **Apakah program membuktikan siapa pengirimnya?** Tidak. Siapa pun dengan public key penerima dapat membuat envelope. Autentikasi pengirim memerlukan tanda tangan digital dan verifikasi identitas.
- **Apa yang terjadi jika ciphertext berubah?** Tag GCM tidak cocok; dekripsi melempar `InvalidTag` dan program tidak menulis plaintext.
- **Apa batasan implementasi ini?** Private key PEM tidak dipasswordkan; file dibaca utuh ke memori; belum ada manajemen identitas/rotasi kunci; dan tidak memberi forward secrecy terhadap kebocoran private key penerima jangka panjang.
