# Getting Started

This note is your **complete guide** to using NoteVault.
See also: [[Welcome to NoteVault]] | [[Markdown Cheatsheet]]

---

## 1. Creating Notes

Click the **+** button in the top-left sidebar, or press `Ctrl+N`.
Type a name for your note and press `Enter`. Your note opens immediately.

> Tip: note names become the `[[link]]` targets — pick meaningful names.

---

## 2. Linking Notes Together

This is the most powerful feature. To link to another note, type:

```
[[Note Name]]
```

- If the note **exists**, it becomes a clickable purple link in preview.
- If the note **doesn't exist yet**, it shows as a grey broken link — you can create it later.
- Use an alias: `[[Note Name|My custom label]]`

Try clicking this: [[Markdown Cheatsheet]]

---

## 3. Tags

Add tags anywhere in your note using `#tag-name`:

#tutorial #getting-started #howto

Tags appear in the **right panel** and the **sidebar tag cloud**. Click any tag to filter notes.

---

## 4. The Editor Toolbar

The toolbar above the editor provides quick formatting:

| Button | Action |
|--------|--------|
| **B** | Bold text |
| *I* | Italic text |
| H1, H2, H3 | Headings |
| ≡ | Bullet list |
| 1. | Ordered list |
| ☑ | Checkbox list |
| ` | Inline code |
| { } | Code block |
| " | Blockquote |
| ⟦⟧ | Insert `[[wiki link]]` |

---

## 5. View Modes

Click the split-view icon in the toolbar to cycle between:

- **Split** — editor on left, preview on right (default)
- **Edit** — full-width editor only
- **Preview** — full-width rendered preview only

---

## 6. Graph View

Press `Ctrl+G` to open the **Graph View**. Every note is a node; every `[[link]]` is an edge.

- Drag nodes to rearrange
- Click a node to open that note
- Filter by name using the search box
- Toggle orphan nodes (notes with no links)

The **right panel** also shows a compact Local Graph showing just the current note's connections.

---

## 7. Backlinks

The right panel shows all notes that **link to the current note**. This lets you trace ideas back to their source.

---

## 8. Search

Press `Ctrl+K` to focus search. NoteVault searches:
- Note titles
- Full note content
- Returns ranked results with context snippets

---

## 9. Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+N` | New note |
| `Ctrl+K` | Search |
| `Ctrl+G` | Graph view |
| `Ctrl+S` | Save now |
| `Ctrl+B` | Bold |
| `Ctrl+I` | Italic |
| `Esc` | Close any modal |

---

## 10. Auto-Save

NoteVault saves your note **automatically** 1.5 seconds after you stop typing. The save status shows in the toolbar:

- **Saving…** — write in progress
- **Saved** ✓ — all changes written to disk

---

*Next: [[Network Security Notes]] | [[Programming Concepts]]*
