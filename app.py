"""
NoteVault v3 — Secure Personal Knowledge Base (Flask)

Security features:
  • Login authentication with PBKDF2-SHA256 password hashing
  • CSRF protection on all state-changing endpoints (synchronizer token pattern)
  • Secure session cookies (HttpOnly, SameSite=Strict, optional Secure flag)
  • Security response headers (CSP, X-Frame-Options, X-Content-Type-Options, etc.)
  • Rate limiting on the login endpoint (blocks brute-force)
  • Constant-time comparisons (no timing oracle on username/password)
  • Path-traversal prevention on all note operations
  • Content length cap (5 MB per note)
  • No sensitive data in error messages
  • Binds to localhost by default; set BIND_HOST=0.0.0.0 only behind a TLS reverse proxy
"""

import os
import re
import glob
import time
import secrets
import hmac
from functools import wraps
from datetime import datetime
from pathlib import Path

from flask import (
    Flask, request, jsonify, render_template,
    session, redirect, abort, make_response,
)
from werkzeug.security import check_password_hash, generate_password_hash

# ── Load .env ────────────────────────────────────────────────────────────────
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

# ── App Setup ─────────────────────────────────────────────────────────────────
app = Flask(__name__)

# Secret key: MUST come from environment in production (setup_vault.py writes it)
_raw_key = os.environ.get("SECRET_KEY") or secrets.token_hex(32)
app.secret_key = _raw_key

HTTPS_ENABLED = os.environ.get("HTTPS", "false").lower() == "true"

app.config.update(
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Strict",
    SESSION_COOKIE_SECURE=HTTPS_ENABLED,
    SESSION_COOKIE_NAME="notevault_sid",
    PERMANENT_SESSION_LIFETIME=86400 * 7,       # 7-day sessions
    MAX_CONTENT_LENGTH=5 * 1024 * 1024,         # 5 MB hard cap on request body
    JSONIFY_PRETTYPRINT_REGULAR=False,
)

NOTES_DIR = Path(__file__).parent / "notes"
NOTES_DIR.mkdir(exist_ok=True)

# Auth credentials (populated from .env by setup_vault.py)
VAULT_USERNAME     = os.environ.get("VAULT_USERNAME", "").strip()
VAULT_PASSWORD_HASH = os.environ.get("VAULT_PASSWORD_HASH", "").strip()
AUTH_ENABLED       = bool(VAULT_USERNAME and VAULT_PASSWORD_HASH)


def _secret_key_problem() -> str:
    """Return why the active secret key is unsafe, or an empty string."""
    key = str(app.secret_key or "")
    if not key:
        return "SECRET_KEY is not set"
    if key.strip().lower() in {
        "change-me-to-64-random-hex-chars", "changeme", "secret",
    }:
        return "SECRET_KEY is a placeholder value"
    if len(key) < 32:
        return "SECRET_KEY is shorter than 32 characters"
    return ""

def _resolve_bind_host() -> str:
    """Return the bind host: localhost by default, explicit opt-in for remote."""
    return os.environ.get("BIND_HOST", "").strip() or "127.0.0.1"

# ── Rate limiter (in-memory, per IP) ─────────────────────────────────────────
_login_attempts: dict[str, list[float]] = {}
_LOGIN_MAX      = 5
_LOGIN_WINDOW   = 60    # seconds
_cleanup_ctr    = 0     # F12: evict stale IPs every N rate-limit checks
_CLEANUP_EVERY  = 100


def _rate_limited(ip: str) -> bool:
    global _cleanup_ctr
    now = time.monotonic()
    hits = [t for t in _login_attempts.get(ip, []) if now - t < _LOGIN_WINDOW]
    _login_attempts[ip] = hits
    # F12: periodically evict IPs whose window has fully expired to prevent unbounded growth
    _cleanup_ctr += 1
    if _cleanup_ctr >= _CLEANUP_EVERY:
        _cleanup_ctr = 0
        stale = [k for k, v in list(_login_attempts.items()) if not v]
        for k in stale:
            del _login_attempts[k]
    return len(hits) >= _LOGIN_MAX


def _record_attempt(ip: str):
    now = time.monotonic()
    hits = [t for t in _login_attempts.get(ip, []) if now - t < _LOGIN_WINDOW]
    hits.append(now)
    _login_attempts[ip] = hits


def _clear_attempts(ip: str):
    _login_attempts.pop(ip, None)


# ── CSRF ──────────────────────────────────────────────────────────────────────
def _csrf_token() -> str:
    """Return (and create if needed) the per-session CSRF token."""
    if "csrf_token" not in session:
        session["csrf_token"] = secrets.token_hex(32)
    return session["csrf_token"]


def _validate_csrf():
    """Abort 403 if the request carries an invalid or missing CSRF token."""
    client_token = (
        request.headers.get("X-CSRF-Token")
        or request.form.get("csrf_token", "")
    )
    server_token = session.get("csrf_token", "")
    if not client_token or not hmac.compare_digest(client_token, server_token):
        abort(403)


# ── Decorators ────────────────────────────────────────────────────────────────
def login_required(f):
    @wraps(f)
    def _inner(*args, **kwargs):
        if AUTH_ENABLED and not session.get("logged_in"):
            if request.path.startswith("/api/"):
                return jsonify({"error": "Authentication required"}), 401
            return redirect("/login")
        return f(*args, **kwargs)
    return _inner


def csrf_protect(f):
    @wraps(f)
    def _inner(*args, **kwargs):
        if request.method in ("POST", "PUT", "PATCH", "DELETE"):
            _validate_csrf()
        return f(*args, **kwargs)
    return _inner


# ── Security response headers ─────────────────────────────────────────────────
# Inline event handlers aren't used; D3 / marked set DOM styles at runtime
# so style-src needs 'unsafe-inline'. All scripts come from self or named CDNs.
_CSP = (
    "default-src 'self'; "
    "script-src 'self' cdn.jsdelivr.net cdnjs.cloudflare.com; "
    "style-src 'self' 'unsafe-inline' cdnjs.cloudflare.com; "
    "img-src 'self' data: https:; "
    "font-src 'self' cdnjs.cloudflare.com; "
    "connect-src 'self'; "
    "frame-ancestors 'none'; "
    "base-uri 'self'; "
    "form-action 'self';"
)


@app.after_request
def _security_headers(resp):
    resp.headers.pop("Server", None)          # F13: suppress Werkzeug version fingerprint
    resp.headers["X-Content-Type-Options"]  = "nosniff"
    resp.headers["X-Frame-Options"]         = "DENY"
    resp.headers["X-XSS-Protection"]        = "1; mode=block"
    resp.headers["Referrer-Policy"]         = "strict-origin-when-cross-origin"
    resp.headers["Permissions-Policy"]      = (
        "geolocation=(), microphone=(), camera=(), payment=()"
    )
    resp.headers["Content-Security-Policy"] = _CSP
    if HTTPS_ENABLED:
        resp.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"

    # Never cache auth-gated pages or API responses
    if request.path.startswith("/api/") or request.path in ("/", "/login"):
        resp.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, private"
        resp.headers["Pragma"]        = "no-cache"
        resp.headers["Expires"]       = "0"
    return resp


# ── Note helpers ──────────────────────────────────────────────────────────────
_SAFE_NAME_RE = re.compile(r"[^\w\s\-./]")


def safe_path(name: str) -> Path:
    """Resolve a note name to an absolute .md path.  Blocks traversal attacks.

    F8 fix: removed the dead-code 'startswith' condition that was always False
    because `resolved` is defined as the resolution of that exact path.
    The sole real guard is the relative_to() call below.
    """
    clean = _SAFE_NAME_RE.sub("", name).strip().strip("/")
    clean = re.sub(r"/+", "/", clean)           # collapse consecutive slashes
    resolved = (NOTES_DIR / (clean + ".md")).resolve()
    # Guard: resolved path must remain inside NOTES_DIR
    try:
        resolved.relative_to(NOTES_DIR.resolve())
    except ValueError:
        raise ValueError("Path traversal blocked")
    return resolved


def _links(content: str) -> list[str]:
    return re.findall(r"\[\[([^\]\|]+?)(?:\|[^\]]+)?\]\]", content)


def _tags(content: str) -> list[str]:
    return list(set(re.findall(r"(?<!\S)#([A-Za-z][A-Za-z0-9_\-]*)", content)))


def _title(content: str, fallback: str) -> str:
    m = re.match(r"^#\s+(.+)", content.strip())
    return m.group(1) if m else fallback


def _all_names() -> list[str]:
    base = str(NOTES_DIR.resolve())
    return [
        str(Path(fp).relative_to(base))[:-3]
        for fp in glob.glob(os.path.join(base, "**", "*.md"), recursive=True)
    ]


# ── Auth routes ───────────────────────────────────────────────────────────────
@app.route("/login", methods=["GET"])
def login_page():
    if not AUTH_ENABLED:
        return redirect("/")
    if session.get("logged_in"):
        return redirect("/")
    return render_template("login.html", csrf_token=_csrf_token(), error=None)


@app.route("/login", methods=["POST"])
def login_post():
    if not AUTH_ENABLED:
        return redirect("/")

    ip = request.remote_addr or "unknown"

    if _rate_limited(ip):
        return render_template("login.html", csrf_token=_csrf_token(),
                               error="Too many attempts. Please wait 60 seconds.")

    # CSRF check for the login form itself
    form_token = request.form.get("csrf_token", "")
    if not form_token or not hmac.compare_digest(form_token, session.get("csrf_token", "")):
        return render_template("login.html", csrf_token=_csrf_token(),
                               error="Invalid request. Please try again.")

    username = request.form.get("username", "").strip()
    password = request.form.get("password", "")

    _record_attempt(ip)

    # Constant-time username compare, then werkzeug PBKDF2 password check
    username_ok = hmac.compare_digest(username, VAULT_USERNAME)
    password_ok = (
        check_password_hash(VAULT_PASSWORD_HASH, password)
        if VAULT_PASSWORD_HASH else False
    )

    if username_ok and password_ok:
        session.clear()
        session.permanent = True
        session["logged_in"]  = True
        session["username"]   = username
        session["csrf_token"] = secrets.token_hex(32)   # fresh token post-login
        _clear_attempts(ip)
        return redirect("/")

    # Uniform delay frustrates timing-based enumeration
    time.sleep(0.6)
    return render_template("login.html", csrf_token=_csrf_token(),
                           error="Invalid username or password.")


@app.route("/logout", methods=["POST"])
def logout():
    _validate_csrf()
    session.clear()
    return redirect("/login" if AUTH_ENABLED else "/")


# ── Main page ─────────────────────────────────────────────────────────────────
@app.route("/")
@login_required
def index():
    return render_template(
        "index.html",
        csrf_token=_csrf_token(),
        auth_enabled=AUTH_ENABLED,
        username=session.get("username", ""),
    )


# ── API — Notes ───────────────────────────────────────────────────────────────
@app.route("/api/notes", methods=["GET"])
@login_required
def list_notes():
    notes = []
    for name in _all_names():
        try:
            fp = safe_path(name)
            stat = fp.stat()
            content = fp.read_text(encoding="utf-8")
            notes.append({
                "name":     name,
                "title":    _title(content, name),
                "tags":     _tags(content),
                "modified": datetime.fromtimestamp(stat.st_mtime).isoformat(),
                "size":     stat.st_size,
                "preview":  content[:120].replace("\n", " "),
            })
        except Exception:
            continue
    notes.sort(key=lambda x: x["modified"], reverse=True)
    return jsonify(notes)


@app.route("/api/notes/<path:name>", methods=["GET"])
@login_required
def get_note(name):
    try:
        fp = safe_path(name)
    except ValueError:
        return jsonify({"error": "Invalid path"}), 400
    if not fp.exists():
        return jsonify({"error": "Note not found"}), 404

    content  = fp.read_text(encoding="utf-8")
    outlinks = _links(content)
    tags     = _tags(content)

    backlinks = []
    for other in _all_names():
        if other == name:
            continue
        try:
            other_content = safe_path(other).read_text(encoding="utf-8")
            if name in _links(other_content):
                backlinks.append(other)
        except Exception:
            continue

    stat = fp.stat()
    return jsonify({
        "name":       name,
        "title":      _title(content, name),
        "content":    content,
        "links":      outlinks,
        "tags":       tags,
        "backlinks":  backlinks,
        "modified":   datetime.fromtimestamp(stat.st_mtime).isoformat(),
        "created":    datetime.fromtimestamp(stat.st_ctime).isoformat(),
        "word_count": len(content.split()),
    })


@app.route("/api/notes/<path:name>", methods=["POST", "PUT"])
@login_required
@csrf_protect
def save_note(name):
    if len(name) > 255:                        # F11: cap note name length
        return jsonify({"error": "Note name too long (max 255 chars)"}), 400
    try:
        fp = safe_path(name)
    except ValueError:
        return jsonify({"error": "Invalid path"}), 400

    data = request.get_json(force=True, silent=True) or {}
    content = data.get("content", "")
    if not isinstance(content, str):
        return jsonify({"error": "Invalid content"}), 400
    if len(content.encode("utf-8")) > 5 * 1024 * 1024:
        return jsonify({"error": "Note exceeds 5 MB limit"}), 413

    fp.parent.mkdir(parents=True, exist_ok=True)
    fp.write_text(content, encoding="utf-8")
    return jsonify({"success": True, "name": name})


@app.route("/api/notes/<path:name>", methods=["DELETE"])
@login_required
@csrf_protect
def delete_note(name):
    try:
        fp = safe_path(name)
    except ValueError:
        return jsonify({"error": "Invalid path"}), 400
    if not fp.exists():
        return jsonify({"error": "Note not found"}), 404
    fp.unlink()
    return jsonify({"success": True})


@app.route("/api/notes/<path:name>/rename", methods=["POST"])
@login_required
@csrf_protect
def rename_note(name):
    try:
        old_fp = safe_path(name)
    except ValueError:
        return jsonify({"error": "Invalid path"}), 400
    if not old_fp.exists():
        return jsonify({"error": "Note not found"}), 404

    data     = request.get_json(force=True, silent=True) or {}
    new_name = (data.get("new_name") or "").strip()
    if not new_name:
        return jsonify({"error": "New name required"}), 400
    if len(new_name) > 255:                    # F11: cap note name length
        return jsonify({"error": "Note name too long (max 255 chars)"}), 400
    try:
        new_fp = safe_path(new_name)
    except ValueError:
        return jsonify({"error": "Invalid new name"}), 400
    if new_fp.exists():
        return jsonify({"error": "A note with that name already exists"}), 409

    new_fp.parent.mkdir(parents=True, exist_ok=True)
    old_fp.rename(new_fp)
    return jsonify({"success": True, "name": new_name})


# ── API — Graph ───────────────────────────────────────────────────────────────
@app.route("/api/graph", methods=["GET"])
@login_required
def get_graph():
    nodes, edges = [], []
    existing = set(_all_names())
    for name in existing:
        try:
            content = safe_path(name).read_text(encoding="utf-8")
            outlinks = _links(content)
            nodes.append({
                "id":         name,
                "title":      _title(content, name),
                "tags":       _tags(content),
                "link_count": len(outlinks),
            })
            for link in outlinks:
                edges.append({"source": name, "target": link})
        except Exception:
            continue
    return jsonify({"nodes": nodes, "edges": edges, "existing": list(existing)})


# ── API — Search ──────────────────────────────────────────────────────────────
@app.route("/api/search", methods=["GET"])
@login_required
def search_notes():
    query = request.args.get("q", "").strip().lower()
    if len(query) < 2 or len(query) > 200:    # F10: cap query length to prevent DoS
        return jsonify([])

    results = []
    for name in _all_names():
        try:
            content = safe_path(name).read_text(encoding="utf-8")
            score, contexts = 0, []
            if query in name.lower():
                score += 10
            lower = content.lower()
            idx = 0
            while (pos := lower.find(query, idx)) != -1:
                score += 1
                if len(contexts) < 2:
                    s = max(0, pos - 40)
                    e = min(len(content), pos + len(query) + 60)
                    contexts.append(content[s:e].replace("\n", " "))
                idx = pos + 1
            if score > 0:
                results.append({
                    "name":     name,
                    "title":    _title(content, name),
                    "score":    score,
                    "contexts": contexts,
                    "tags":     _tags(content),
                })
        except Exception:
            continue

    results.sort(key=lambda x: x["score"], reverse=True)
    return jsonify(results[:20])


# ── API — Tags ────────────────────────────────────────────────────────────────
@app.route("/api/tags", methods=["GET"])
@login_required
def list_tags():
    tag_map: dict[str, list[str]] = {}
    for name in _all_names():
        try:
            content = safe_path(name).read_text(encoding="utf-8")
            for tag in _tags(content):
                tag_map.setdefault(tag, []).append(name)
        except Exception:
            continue
    return jsonify(tag_map)


# ── API — Session info ────────────────────────────────────────────────────────
@app.route("/api/me", methods=["GET"])
@login_required
def me():
    return jsonify({
        "username":     session.get("username", ""),
        "auth_enabled": AUTH_ENABLED,
    })


# ── Entry point ───────────────────────────────────────────────────────────────
if __name__ == "__main__":
    if AUTH_ENABLED:
        problem = _secret_key_problem()
        if problem:
            print(f"\n  ✗  Cannot start: {problem}.")
            print("     Run setup_vault.py to generate a strong SECRET_KEY, or set")
            print("     SECRET_KEY to a random value of at least 32 characters.\n")
            sys.exit(1)
        host = _resolve_bind_host()
        if host not in ("127.0.0.1", "::1", "localhost"):
            print("\n  ⚠  Remote bind enabled: NoteVault is serving over plain HTTP")
            print("     without TLS. Use a reverse proxy with HTTPS, or omit BIND_HOST")
            print("     to listen on localhost only.\n")
    else:
        print("\n  ⚠  Authentication is NOT configured.")
        print("  Run  python setup_vault.py  to set up a username and password.")
        print("  Until then, NoteVault binds to localhost only (127.0.0.1).\n")
        host = "127.0.0.1"

    print(f"  NoteVault → http://{host}:5000\n")
    app.run(debug=False, host=host, port=5000)
