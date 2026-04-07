"""
NoteVault - A personal knowledge base inspired by Obsidian
Flask backend: handles note CRUD, graph data, and full-text search.
"""

import os
import re
import glob
from datetime import datetime
from flask import Flask, request, jsonify, render_template

app = Flask(__name__)

NOTES_DIR = os.path.join(os.path.dirname(__file__), "notes")
os.makedirs(NOTES_DIR, exist_ok=True)

# ─── Helpers ────────────────────────────────────────────────────────────────

def safe_path(name: str) -> str:
    """Resolve a note name to an absolute .md path, preventing directory traversal."""
    path = os.path.realpath(os.path.join(NOTES_DIR, name + ".md"))
    if not path.startswith(os.path.realpath(NOTES_DIR)):
        raise ValueError("Invalid note path")
    return path

def extract_links(content: str) -> list:
    return re.findall(r"\[\[([^\]\|]+?)(?:\|[^\]]+)?\]\]", content)

def extract_tags(content: str) -> list:
    return list(set(re.findall(r"(?<!\S)#([A-Za-z][A-Za-z0-9_\-]*)", content)))

def extract_title(content: str, fallback: str) -> str:
    m = re.match(r"^#\s+(.+)", content.strip())
    return m.group(1) if m else fallback

def all_note_names() -> list:
    pattern = os.path.join(NOTES_DIR, "**", "*.md")
    names = []
    for fp in glob.glob(pattern, recursive=True):
        rel = os.path.relpath(fp, NOTES_DIR)
        names.append(rel[:-3])  # strip .md
    return names

# ─── Routes ─────────────────────────────────────────────────────────────────

@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/notes", methods=["GET"])
def list_notes():
    notes = []
    for name in all_note_names():
        try:
            fp = safe_path(name)
            stat = os.stat(fp)
            with open(fp, "r", encoding="utf-8") as f:
                content = f.read()
            notes.append({
                "name": name,
                "title": extract_title(content, name),
                "tags": extract_tags(content),
                "modified": datetime.fromtimestamp(stat.st_mtime).isoformat(),
                "size": stat.st_size,
                "preview": content[:120].replace("\n", " "),
            })
        except Exception:
            continue
    notes.sort(key=lambda x: x["modified"], reverse=True)
    return jsonify(notes)


@app.route("/api/notes/<path:name>", methods=["GET"])
def get_note(name):
    try:
        fp = safe_path(name)
    except ValueError:
        return jsonify({"error": "Invalid path"}), 400

    if not os.path.exists(fp):
        return jsonify({"error": "Note not found"}), 404

    with open(fp, "r", encoding="utf-8") as f:
        content = f.read()

    links = extract_links(content)
    tags = extract_tags(content)

    # Backlinks: notes that link TO this note
    backlinks = []
    for other_name in all_note_names():
        if other_name == name:
            continue
        try:
            other_fp = safe_path(other_name)
            with open(other_fp, "r", encoding="utf-8") as f:
                other_content = f.read()
            if name in extract_links(other_content):
                backlinks.append(other_name)
        except Exception:
            continue

    stat = os.stat(fp)
    return jsonify({
        "name": name,
        "title": extract_title(content, name),
        "content": content,
        "links": links,
        "tags": tags,
        "backlinks": backlinks,
        "modified": datetime.fromtimestamp(stat.st_mtime).isoformat(),
        "created": datetime.fromtimestamp(stat.st_ctime).isoformat(),
        "word_count": len(content.split()),
    })


@app.route("/api/notes/<path:name>", methods=["POST", "PUT"])
def save_note(name):
    try:
        fp = safe_path(name)
    except ValueError:
        return jsonify({"error": "Invalid path"}), 400

    data = request.get_json(force=True)
    content = data.get("content", "")

    os.makedirs(os.path.dirname(fp), exist_ok=True)
    with open(fp, "w", encoding="utf-8") as f:
        f.write(content)

    return jsonify({"success": True, "name": name})


@app.route("/api/notes/<path:name>", methods=["DELETE"])
def delete_note(name):
    try:
        fp = safe_path(name)
    except ValueError:
        return jsonify({"error": "Invalid path"}), 400

    if not os.path.exists(fp):
        return jsonify({"error": "Note not found"}), 404

    os.remove(fp)
    return jsonify({"success": True})


@app.route("/api/notes/<path:name>/rename", methods=["POST"])
def rename_note(name):
    try:
        old_fp = safe_path(name)
    except ValueError:
        return jsonify({"error": "Invalid path"}), 400

    if not os.path.exists(old_fp):
        return jsonify({"error": "Note not found"}), 404

    data = request.get_json(force=True)
    new_name = data.get("new_name", "").strip()
    if not new_name:
        return jsonify({"error": "New name required"}), 400

    try:
        new_fp = safe_path(new_name)
    except ValueError:
        return jsonify({"error": "Invalid new path"}), 400

    if os.path.exists(new_fp):
        return jsonify({"error": "Note already exists"}), 409

    os.makedirs(os.path.dirname(new_fp), exist_ok=True)
    os.rename(old_fp, new_fp)
    return jsonify({"success": True, "name": new_name})


@app.route("/api/graph", methods=["GET"])
def get_graph():
    nodes = []
    edges = []
    existing = set(all_note_names())

    for name in existing:
        try:
            fp = safe_path(name)
            with open(fp, "r", encoding="utf-8") as f:
                content = f.read()
            links = extract_links(content)
            tags = extract_tags(content)
            nodes.append({
                "id": name,
                "title": extract_title(content, name),
                "tags": tags,
                "link_count": len(links),
            })
            for link in links:
                edges.append({"source": name, "target": link})
        except Exception:
            continue

    return jsonify({"nodes": nodes, "edges": edges, "existing": list(existing)})


@app.route("/api/search", methods=["GET"])
def search_notes():
    query = request.args.get("q", "").strip().lower()
    if len(query) < 2:
        return jsonify([])

    results = []
    for name in all_note_names():
        try:
            fp = safe_path(name)
            with open(fp, "r", encoding="utf-8") as f:
                content = f.read()

            score = 0
            contexts = []

            if query in name.lower():
                score += 10

            lower = content.lower()
            idx = 0
            while True:
                pos = lower.find(query, idx)
                if pos == -1:
                    break
                score += 1
                start = max(0, pos - 40)
                end = min(len(content), pos + len(query) + 60)
                ctx = content[start:end].replace("\n", " ")
                if len(contexts) < 2:
                    contexts.append(ctx)
                idx = pos + 1

            if score > 0:
                results.append({
                    "name": name,
                    "title": extract_title(content, name),
                    "score": score,
                    "contexts": contexts,
                    "tags": extract_tags(content),
                })
        except Exception:
            continue

    results.sort(key=lambda x: x["score"], reverse=True)
    return jsonify(results[:20])


@app.route("/api/tags", methods=["GET"])
def list_tags():
    tag_map = {}
    for name in all_note_names():
        try:
            fp = safe_path(name)
            with open(fp, "r", encoding="utf-8") as f:
                content = f.read()
            for tag in extract_tags(content):
                tag_map.setdefault(tag, []).append(name)
        except Exception:
            continue
    return jsonify(tag_map)


if __name__ == "__main__":
    print("\n  NoteVault is running → http://127.0.0.1:5000\n")
    app.run(debug=True, port=5000)
