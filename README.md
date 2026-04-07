# NoteVault

A personal knowledge base application inspired by [Obsidian](https://obsidian.md). Write notes in Markdown, connect them with `[[wiki links]]`, organize with `#tags`, and visualize your knowledge as an interactive graph.

![Python](https://img.shields.io/badge/Python-3.8%2B-blue)
![Flask](https://img.shields.io/badge/Flask-2.3%2B-green)
![License](https://img.shields.io/badge/License-MIT-purple)

---

## Features

| Feature | Description |
|---------|-------------|
| **Markdown Editor** | Live split-view editor and preview |
| **Wiki Links** | `[[Note Name]]` bidirectional linking |
| **Tags** | `#hashtag` support with sidebar tag cloud |
| **Graph View** | D3.js force-directed graph of note connections |
| **Backlinks** | See which notes link to the current one |
| **Full-text Search** | Instant `Ctrl+K` search with context snippets |
| **Auto-save** | Notes save automatically as you type |
| **Local storage** | All notes saved as `.md` files — no cloud, no lock-in |
| **Interactive Tutorial** | Built-in guided tour (click the **?** button) |

---

## Quick Start

### Prerequisites

- Python 3.8 or newer
- pip

### Install & Run

```bash
# 1. Clone the repository
git clone https://github.com/YOUR_USERNAME/notevault.git
cd notevault

# 2. Install dependencies
pip install -r requirements.txt

# 3. Start the server
python app.py

# 4. Open in your browser
# → http://127.0.0.1:5000
```

Your notes are stored in the `notes/` directory as plain `.md` files.

---

## Usage

### Creating a Note
- Click **+** in the sidebar, or press `Ctrl+N`
- Type a name and press `Enter`

### Linking Notes
```markdown
[[Note Name]]               ← links to another note
[[Note Name|Custom label]]  ← alias link
```
Links appear as clickable text in preview. Broken links (target doesn't exist) show in grey.

### Tagging
```markdown
#programming  #todo  #idea
```
Tags appear in the sidebar tag cloud. Click any tag to filter the note list.

### Graph View
Press `Ctrl+G` or click the graph icon to open the full graph view.
- Drag nodes to rearrange
- Click a node to open that note
- Filter by name using the search box

### Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+N` | New note |
| `Ctrl+K` | Search |
| `Ctrl+G` | Graph view |
| `Ctrl+S` | Save now |
| `Ctrl+B` | Bold |
| `Ctrl+I` | Italic |
| `Esc` | Close modals |

---

## Project Structure

```
notevault/
├── app.py              ← Flask backend (REST API)
├── requirements.txt    ← Python dependencies
├── notes/              ← Your Markdown notes (plain files)
│   ├── Welcome to NoteVault.md
│   ├── Getting Started.md
│   └── ...
├── templates/
│   └── index.html      ← Single-page application shell
└── static/
    ├── css/
    │   └── style.css   ← Dark theme (Catppuccin Mocha-inspired)
    └── js/
        ├── app.js      ← Core application logic
        ├── graph.js    ← D3.js graph visualization
        └── tutorial.js ← Interactive guided tour
```

---

## API Reference

All endpoints return JSON.

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/notes` | List all notes |
| `GET` | `/api/notes/<name>` | Get note content + metadata |
| `POST` | `/api/notes/<name>` | Create or update a note |
| `DELETE` | `/api/notes/<name>` | Delete a note |
| `POST` | `/api/notes/<name>/rename` | Rename a note |
| `GET` | `/api/graph` | Get graph nodes + edges |
| `GET` | `/api/search?q=query` | Full-text search |
| `GET` | `/api/tags` | List all tags and their notes |

---

## Technology Stack

- **Backend**: Python / Flask
- **Frontend**: Vanilla HTML, CSS, JavaScript (no build step)
- **Markdown**: [marked.js](https://marked.js.org/)
- **Graph**: [D3.js v7](https://d3js.org/)
- **Syntax highlighting**: [highlight.js](https://highlightjs.org/)
- **Storage**: Local `.md` files (no database)

---

## License

MIT License — free to use, modify, and distribute.
