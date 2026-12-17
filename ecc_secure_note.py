"""Encrypt and decrypt files using ephemeral ECDH (P-256) and AES-GCM."""

from __future__ import annotations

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


VERSION = 1
CURVE_NAME = "secp256r1"
HKDF_INFO = b"KriptoKirim file encryption v1"
AAD_PREFIX = b"KriptoKirim envelope v1\0"
SALT_SIZE = 16
NONCE_SIZE = 12


class UserInputError(Exception):
    """An expected error caused by invalid input or file operations."""


def _b64encode(value: bytes) -> str:
    return base64.b64encode(value).decode("ascii")


def _b64decode(value: object, field: str) -> bytes:
    if not isinstance(value, str):
        raise UserInputError(f"Field '{field}' harus berupa string Base64.")
    try:
        return base64.b64decode(value, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise UserInputError(f"Field '{field}' bukan Base64 yang valid.") from exc


def _aad(ephemeral_public_der: bytes) -> bytes:
    return AAD_PREFIX + ephemeral_public_der


def _derive_key(shared_secret: bytes, salt: bytes) -> bytes:
    return HKDF(
        algorithm=hashes.SHA256(),
        length=32,
        salt=salt,
        info=HKDF_INFO,
    ).derive(shared_secret)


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


def _read_input(path: Path) -> bytes:
    try:
        return path.read_bytes()
    except OSError as exc:
        raise UserInputError(f"Tidak dapat membaca file: {path}: {exc}") from exc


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


if __name__ == "__main__":
    raise SystemExit(main())
