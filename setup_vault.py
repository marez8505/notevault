#!/usr/bin/env python3
"""
NoteVault Setup — run this once before starting the server.

Creates (or updates) a .env file with:
  VAULT_USERNAME      — your login username
  VAULT_PASSWORD_HASH — PBKDF2-SHA256 hash of your password
  SECRET_KEY          — random 64-hex-char Flask session key

Usage:
  python setup_vault.py
"""

import getpass
import os
import re
import secrets
import sys
from pathlib import Path
from werkzeug.security import generate_password_hash

ENV_PATH = Path(".env")

# ── Helpers ────────────────────────────────────────────────────────────────────

def _write_env(content: str) -> None:
    """Write .env with owner-only permissions where the platform supports them.

    The file contains the Flask session key and the password hash, so it
    must not be readable by other local users.  os.open creates new files
    with 0600 from the start, and chmod tightens existing broader files.
    """
    fd = os.open(ENV_PATH, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    try:
        os.write(fd, content.encode("utf-8"))
    finally:
        os.close(fd)
    try:
        os.chmod(ENV_PATH, 0o600)
    except OSError:
        # Windows ACLs are platform-managed; chmod cannot restrict them.
        pass


def _update_env(key: str, value: str):
    """Write or overwrite a single KEY=value line in .env."""
    lines = ENV_PATH.read_text().splitlines(keepends=True) if ENV_PATH.exists() else []
    pattern = re.compile(rf"^{re.escape(key)}\s*=.*$")
    replaced = False
    new_lines = []
    for line in lines:
        if pattern.match(line.rstrip()):
            new_lines.append(f"{key}={value}\n")
            replaced = True
        else:
            new_lines.append(line)
    if not replaced:
        new_lines.append(f"{key}={value}\n")
    _write_env("".join(new_lines))


def _prompt_username() -> str:
    while True:
        name = input("  Username: ").strip()
        if not name:
            print("  ✗  Username cannot be empty.")
            continue
        if not re.match(r"^[A-Za-z0-9_\-\.]{1,64}$", name):
            print("  ✗  Only letters, digits, _ - . allowed (max 64 chars).")
            continue
        return name


def _prompt_password() -> str:
    while True:
        pwd = getpass.getpass("  Password (min 12 chars): ")
        if len(pwd) < 12:
            print("  ✗  Password must be at least 12 characters.")
            continue
        pwd2 = getpass.getpass("  Confirm password: ")
        if pwd != pwd2:
            print("  ✗  Passwords do not match. Try again.\n")
            continue
        return pwd


# ── Main ──────────────────────────────────────────────────────────────────────

def main():
    print()
    print("  ┌─────────────────────────────────┐")
    print("  │  NoteVault — First-Run Setup     │")
    print("  └─────────────────────────────────┘")
    print()

    # Warn if credentials already exist
    if ENV_PATH.exists():
        content = ENV_PATH.read_text()
        if "VAULT_USERNAME" in content:
            ans = input("  ⚠  Existing credentials found. Overwrite? [y/N]: ").strip().lower()
            if ans != "y":
                print("  Cancelled.\n")
                sys.exit(0)
        print()

    username = _prompt_username()
    password = _prompt_password()

    print()
    print("  Hashing password…", end=" ", flush=True)
    # PBKDF2-SHA256, 260,000 iterations (Werkzeug default)
    pwd_hash   = generate_password_hash(password, method="pbkdf2:sha256")
    secret_key = secrets.token_hex(32)
    print("done.")

    _update_env("VAULT_USERNAME",     username)
    _update_env("VAULT_PASSWORD_HASH", pwd_hash)
    _update_env("SECRET_KEY",          secret_key)

    print()
    print(f"  ✓  Credentials saved to {ENV_PATH.resolve()}")
    print("     Your password is hashed — never stored in plain text.")
    print()
    print("  ─────────────────────────────────────────────────")
    print("  Start NoteVault:   python app.py")
    print("  Open in browser:   http://127.0.0.1:5000")
    print("  For LAN access, set BIND_HOST=0.0.0.0 and use a TLS reverse proxy.")
    print("  ─────────────────────────────────────────────────")
    print()


if __name__ == "__main__":
    main()
