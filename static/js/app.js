/**
 * NoteVault — Core Application Logic
 * Handles note CRUD, editor, search, backlinks, auto-save, keyboard shortcuts
 */

// ─── CSRF token (injected by Flask into <meta name="csrf-token">) ───────────
const CSRF_TOKEN = document.querySelector('meta[name="csrf-token"]')?.content || '';

// ─── State ─────────────────────────────────────────────────────────────────
const state = {
  notes: [],
  currentNote: null,
  viewMode: "split",   // split | edit | preview
  isDirty: false,
  saveTimer: null,
  searchActive: false,
  selectedTag: null,
};

// ─── DOM refs ───────────────────────────────────────────────────────────────
const $ = id => document.getElementById(id);
const els = {
  noteList:       $("note-list"),
  noteCount:      $("note-count"),
  searchInput:    $("search-input"),
  searchClear:    $("search-clear"),
  searchPanel:    $("search-results-panel"),
  searchResults:  $("search-results"),
  noteListPanel:  $("note-list-panel"),
  tagCloud:       $("tag-cloud"),

  welcome:        $("welcome-splash"),
  editor:         $("note-editor"),
  editorBody:     $("editor-body"),
  textarea:       $("editor-textarea"),
  previewContent: $("preview-content"),
  breadcrumb:     $("note-breadcrumb"),
  saveStatus:     $("save-status"),
  wordCount:      $("word-count"),
  charCount:      $("char-count"),
  lineCount:      $("line-count"),
  noteModified:   $("note-modified"),

  rpTags:         $("rp-tags"),
  rpLinks:        $("rp-links"),
  rpBacklinks:    $("rp-backlinks"),
  backlinksCount: $("backlinks-count"),
  noBacklinks:    $("no-backlinks"),
};

// ─── API helpers (all calls include CSRF token + session cookie) ─────────────
const api = {
  _handle401(r) {
    if (r.status === 401) {
      // Session expired or not logged in — redirect to login
      window.location.href = '/login';
      throw new Error('Session expired');
    }
    if (r.status === 403) {
      toast('Security error — please refresh the page.', 'error');
      throw new Error('CSRF validation failed');
    }
  },
  async get(url) {
    const r = await fetch(url, { credentials: 'same-origin' });
    this._handle401(r);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  },
  async post(url, body) {
    const r = await fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': CSRF_TOKEN,
      },
      body: JSON.stringify(body),
    });
    this._handle401(r);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  },
  async del(url) {
    const r = await fetch(url, {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { 'X-CSRF-Token': CSRF_TOKEN },
    });
    this._handle401(r);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  },
};

// ─── Toast notifications ──────────────────────────────────────────────────
function toast(msg, type = "info", duration = 3000) {
  const container = $("toast-container");
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => {
    el.classList.add("out");
    setTimeout(() => el.remove(), 200);
  }, duration);
}

// ─── Markdown renderer ────────────────────────────────────────────────────
// ─── HTML-escaping helper (F1–F4, F16) ──────────────────────────────────────
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

function setupMarked(existingNoteNames) {
  const renderer = new marked.Renderer();

  // Wiki links: [[Note Name]] → clickable link
  renderer.paragraph = (text) => {
    // Process [[links]] in the text
    const processed = text.replace(
      /\[\[([^\]\|]+?)(?:\|([^\]]+))?\]\]/g,
      (_, target, label) => {
        const display = label || target;
        const exists = existingNoteNames.includes(target);
        const cls = exists ? "wiki-link" : "wiki-link broken";
        return `<a href="#" class="${cls}" data-note="${target}" title="${exists ? 'Open: ' + target : 'Note not found: ' + target}">${display}</a>`;
      }
    );
    // Process #tags
    const withTags = processed.replace(
      /(?<!\S)#([A-Za-z][A-Za-z0-9_\-]*)/g,
      (_, tag) => `<span class="tag-inline" data-tag="${tag}">#${tag}</span>`
    );
    return `<p>${withTags}</p>`;
  };

  renderer.code = (code, lang) => {
    const language = lang && hljs.getLanguage(lang) ? lang : "plaintext";
    const highlighted = hljs.highlight(code, { language }).value;
    return `<pre><code class="hljs language-${language}">${highlighted}</code></pre>`;
  };

  // Checkboxes for - [ ] and - [x]
  renderer.listitem = (text) => {
    const unchecked = text.replace(/^\[ \]\s+/, '<input type="checkbox" disabled> ');
    const checked = unchecked.replace(/^\[x\]\s+/i, '<input type="checkbox" disabled checked> ');
    return `<li>${checked}</li>`;
  };

  marked.setOptions({ renderer, gfm: true, breaks: true });
}

function renderMarkdown(content, noteNames = []) {
  setupMarked(noteNames);
  // Replace wiki links before parsing so marked doesn't eat the brackets
  return marked.parse(content);
}

// ─── Note list ────────────────────────────────────────────────────────────
async function loadNotes() {
  try {
    state.notes = await api.get("/api/notes");
    renderNoteList(state.notes);
    renderTagCloud();
  } catch (e) {
    toast("Failed to load notes", "error");
  }
}

function renderNoteList(notes) {
  els.noteList.innerHTML = "";
  els.noteCount.textContent = notes.length;

  if (notes.length === 0) {
    const msg = document.createElement("div");
    msg.className = "no-results";
    msg.style.padding = "14px";
    msg.textContent = "No notes yet. Create one!";
    els.noteList.appendChild(msg);
    return;
  }

  // Static SVG icon template — no user data, safe to set once and clone
  const _iconTpl = document.createElement("div");
  _iconTpl.innerHTML = '<svg class="note-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>';

  notes.forEach(note => {
    const item = document.createElement("div");
    item.className = "note-item" + (state.currentNote?.name === note.name ? " active" : "");
    item.dataset.name = note.name;

    // F1: note.title is user-supplied — use textContent, never innerHTML
    const titleSpan = document.createElement("span");
    titleSpan.className = "note-title";
    titleSpan.title = note.title;
    titleSpan.textContent = note.title;

    const tagsRow = document.createElement("span");
    tagsRow.className = "note-tags-row";
    note.tags.slice(0, 2).forEach(t => {
      const miniTag = document.createElement("span");
      miniTag.className = "mini-tag";
      miniTag.textContent = "#" + t;
      tagsRow.appendChild(miniTag);
    });

    item.appendChild(_iconTpl.firstChild.cloneNode(true));
    item.appendChild(titleSpan);
    item.appendChild(tagsRow);
    item.addEventListener("click", () => openNote(note.name));
    els.noteList.appendChild(item);
  });
}

async function renderTagCloud() {
  try {
    const tags = await api.get("/api/tags");
    els.tagCloud.innerHTML = "";
    const sorted = Object.entries(tags).sort((a, b) => b[1].length - a[1].length);
    if (sorted.length === 0) {
      els.tagCloud.innerHTML = `<span style="font-size:12px;color:var(--muted);padding:4px 4px">No tags yet. Add #tags in your notes.</span>`;
      return;
    }
    sorted.forEach(([tag, notes]) => {
      const pill = document.createElement("span");
      pill.className = "tag-pill";
      pill.innerHTML = `#${tag} <span class="tag-count">${notes.length}</span>`;
      pill.addEventListener("click", () => filterByTag(tag));
      els.tagCloud.appendChild(pill);
    });
  } catch (e) {
    console.error("Tags load error:", e);
  }
}

function filterByTag(tag) {
  state.selectedTag = tag;
  const filtered = state.notes.filter(n => n.tags.includes(tag));
  renderNoteList(filtered);
  toast(`Showing ${filtered.length} note(s) tagged #${tag}`, "info", 2000);
}

// ─── Open/close note ──────────────────────────────────────────────────────
async function openNote(name) {
  if (state.isDirty) {
    await saveCurrentNote(true);
  }
  try {
    const note = await api.get(`/api/notes/${encodeURIComponent(name)}`);
    state.currentNote = note;
    state.isDirty = false;

    // Show editor, hide welcome
    els.welcome.classList.add("hidden");
    els.editor.classList.remove("hidden");

    // Populate editor
    els.textarea.value = note.content;
    // F3: note.title is user-supplied — never put in innerHTML
    els.breadcrumb.textContent = '';
    const _bcSpan = document.createElement('span');
    _bcSpan.className = 'note-name';
    _bcSpan.textContent = note.title;
    els.breadcrumb.appendChild(_bcSpan);
    $("note-modified").textContent = formatDate(note.modified);

    // Render preview
    renderPreview();
    updateStats();
    renderRightPanel(note);

    // Update active state in sidebar
    document.querySelectorAll(".note-item").forEach(el => {
      el.classList.toggle("active", el.dataset.name === name);
    });

    // Focus editor
    if (state.viewMode !== "preview") {
      els.textarea.focus();
    }

    // Update local graph
    NoteGraph.renderLocal(note.name, note.links || [], note.backlinks || []);

    setSaveStatus("saved");
  } catch (e) {
    toast(`Could not open note: ${name}`, "error");
  }
}

function renderPreview() {
  if (!state.currentNote) return;
  const noteNames = state.notes.map(n => n.name);

  // F15: if DOMPurify failed to load, fall back to plain-text rendering.
  // Never inject rawHtml without sanitization — doing so enables stored XSS.
  if (typeof DOMPurify === 'undefined') {
    els.previewContent.textContent = els.textarea.value;
    return;
  }

  const rawHtml = renderMarkdown(els.textarea.value, noteNames);
  // Sanitize with DOMPurify before injecting into the DOM.
  const clean = DOMPurify.sanitize(rawHtml, {
    ADD_ATTR: ['data-note', 'data-tag', 'checked', 'disabled'],
    ALLOW_DATA_ATTR: true,
    FORBID_SCRIPTS: true,
    FORBID_TAGS: ['script', 'object', 'embed', 'iframe'],
  });

  els.previewContent.innerHTML = clean;

  // Wire up wiki link clicks
  els.previewContent.querySelectorAll(".wiki-link").forEach(a => {
    a.addEventListener("click", e => {
      e.preventDefault();
      const target = a.dataset.note;
      if (target) openNote(target);
    });
  });

  // Wire up tag clicks
  els.previewContent.querySelectorAll(".tag-inline").forEach(span => {
    span.addEventListener("click", () => filterByTag(span.dataset.tag));
  });
}

function renderRightPanel(note) {
  // Tags
  els.rpTags.innerHTML = "";
  if (note.tags.length > 0) {
    note.tags.forEach(tag => {
      const el = document.createElement("span");
      el.className = "rp-tag";
      el.textContent = `#${tag}`;
      el.addEventListener("click", () => filterByTag(tag));
      els.rpTags.appendChild(el);
    });
  } else {
    els.rpTags.innerHTML = `<span style="font-size:12px;color:var(--muted)">No tags</span>`;
  }

  // Outgoing links
  els.rpLinks.innerHTML = "";
  if (note.links.length > 0) {
    const existing = state.notes.map(n => n.name);
    // Static icon template — safe to set once and clone
    const _linkIconTpl = document.createElement("div");
    _linkIconTpl.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/></svg>';
    note.links.forEach(link => {
      const el = document.createElement("div");
      el.className = "rp-link-item" + (existing.includes(link) ? "" : " missing");
      // F16: link names are user-controlled note titles — use DOM methods
      el.appendChild(_linkIconTpl.firstChild.cloneNode(true));
      el.appendChild(document.createTextNode(link));
      if (existing.includes(link)) {
        el.addEventListener("click", () => openNote(link));
      }
      els.rpLinks.appendChild(el);
    });
  } else {
    const noLinks = document.createElement("span");
    noLinks.style.cssText = "font-size:12px;color:var(--muted)";
    noLinks.textContent = "No outgoing links";
    els.rpLinks.appendChild(noLinks);
  }

  // Backlinks
  els.rpBacklinks.innerHTML = "";
  els.backlinksCount.textContent = note.backlinks.length;
  if (note.backlinks.length > 0) {
    els.noBacklinks.classList.add("hidden");
    // Static icon template — safe to set once and clone
    const _blIconTpl = document.createElement("div");
    _blIconTpl.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>';
    note.backlinks.forEach(bl => {
      const el = document.createElement("div");
      el.className = "backlink-item";
      // F16: backlink names are user-controlled note titles — use DOM methods
      el.appendChild(_blIconTpl.firstChild.cloneNode(true));
      el.appendChild(document.createTextNode(bl));
      el.addEventListener("click", () => openNote(bl));
      els.rpBacklinks.appendChild(el);
    });
  } else {
    els.noBacklinks.classList.remove("hidden");
  }
}

// ─── Save note ────────────────────────────────────────────────────────────
async function saveCurrentNote(silent = false) {
  if (!state.currentNote) return;
  setSaveStatus("saving");
  try {
    const content = els.textarea.value;
    await api.post(`/api/notes/${encodeURIComponent(state.currentNote.name)}`, { content });
    state.isDirty = false;
    state.currentNote.content = content;
    setSaveStatus("saved");
    await loadNotes();
    // Re-render right panel with fresh data
    const updated = await api.get(`/api/notes/${encodeURIComponent(state.currentNote.name)}`);
    state.currentNote = updated;
    renderRightPanel(updated);
    NoteGraph.renderLocal(updated.name, updated.links, updated.backlinks);
    if (!silent) toast("Note saved", "success", 1500);
  } catch (e) {
    setSaveStatus("error");
    toast("Save failed", "error");
  }
}

function setSaveStatus(status) {
  els.saveStatus.className = "save-status " + status;
  els.saveStatus.textContent = status === "saving" ? "Saving…" : status === "saved" ? "Saved" : "Error";
}

function scheduleSave() {
  state.isDirty = true;
  setSaveStatus("saving");
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(() => saveCurrentNote(true), 1500);
}

// ─── Create new note ──────────────────────────────────────────────────────
function openNewNoteModal() {
  const modal = $("new-note-modal");
  const input = $("new-note-name");
  modal.classList.remove("hidden");
  input.value = "";
  input.focus();
}

function closeNewNoteModal() {
  $("new-note-modal").classList.add("hidden");
}

async function createNote() {
  const name = $("new-note-name").value.trim();
  if (!name) { toast("Please enter a note name", "error"); return; }

  const exists = state.notes.find(n => n.name.toLowerCase() === name.toLowerCase());
  if (exists) { toast("A note with that name already exists", "error"); return; }

  const content = `# ${name}\n\n`;
  try {
    await api.post(`/api/notes/${encodeURIComponent(name)}`, { content });
    closeNewNoteModal();
    await loadNotes();
    await openNote(name);
    toast(`Created: ${name}`, "success", 1500);
  } catch (e) {
    toast("Failed to create note", "error");
  }
}

// ─── Delete note ──────────────────────────────────────────────────────────
async function deleteCurrentNote() {
  if (!state.currentNote) return;
  const name = state.currentNote.name;
  if (!confirm(`Delete "${name}"? This cannot be undone.`)) return;

  try {
    await api.del(`/api/notes/${encodeURIComponent(name)}`);
    state.currentNote = null;
    state.isDirty = false;
    els.editor.classList.add("hidden");
    els.welcome.classList.remove("hidden");
    await loadNotes();
    toast(`Deleted: ${name}`, "info");
  } catch (e) {
    toast("Delete failed", "error");
  }
}

// ─── Rename note ──────────────────────────────────────────────────────────
function openRenameModal() {
  if (!state.currentNote) return;
  const modal = $("rename-modal");
  $("rename-input").value = state.currentNote.name;
  modal.classList.remove("hidden");
  $("rename-input").focus();
  $("rename-input").select();
}

async function renameNote() {
  const newName = $("rename-input").value.trim();
  if (!newName) { toast("Enter a new name", "error"); return; }
  if (newName === state.currentNote.name) { $("rename-modal").classList.add("hidden"); return; }

  try {
    await api.post(`/api/notes/${encodeURIComponent(state.currentNote.name)}/rename`, { new_name: newName });
    $("rename-modal").classList.add("hidden");
    await loadNotes();
    await openNote(newName);
    toast(`Renamed to: ${newName}`, "success", 1500);
  } catch (e) {
    toast("Rename failed", "error");
  }
}

// ─── View mode toggle ─────────────────────────────────────────────────────
function toggleViewMode() {
  const modes = ["split", "edit", "preview"];
  const idx = modes.indexOf(state.viewMode);
  state.viewMode = modes[(idx + 1) % modes.length];

  const body = els.editorBody;
  body.classList.remove("edit-only", "preview-only");
  if (state.viewMode === "edit") body.classList.add("edit-only");
  if (state.viewMode === "preview") body.classList.add("preview-only");

  if (state.viewMode !== "edit") renderPreview();
  toast(`View: ${state.viewMode}`, "info", 1000);
}

// ─── Toolbar format actions ───────────────────────────────────────────────
const FORMATS = {
  bold:      { wrap: "**", label: "bold" },
  italic:    { wrap: "_", label: "italic" },
  strike:    { wrap: "~~", label: "strikethrough" },
  code:      { wrap: "`", label: "code" },
  h1:        { prefix: "# ", label: "Heading 1" },
  h2:        { prefix: "## ", label: "Heading 2" },
  h3:        { prefix: "### ", label: "Heading 3" },
  ul:        { prefix: "- ", label: "list" },
  ol:        { prefix: "1. ", label: "ordered list" },
  check:     { prefix: "- [ ] ", label: "checkbox" },
  quote:     { prefix: "> ", label: "blockquote" },
  hr:        { insert: "\n---\n", label: "rule" },
  codeblock: { block: "```\n", end: "\n```", label: "code block" },
  link:      { wrap: "[[", wrapEnd: "]]", label: "wiki link", placeholder: "Note Name" },
};

function applyFormat(format) {
  const ta = els.textarea;
  const start = ta.selectionStart;
  const end = ta.selectionEnd;
  const selected = ta.value.substring(start, end);
  const f = FORMATS[format];
  if (!f) return;

  let newText = ta.value;
  let newStart = start, newEnd = end;

  if (f.insert) {
    newText = ta.value.substring(0, start) + f.insert + ta.value.substring(end);
    newStart = newEnd = start + f.insert.length;
  } else if (f.prefix) {
    const lineStart = ta.value.lastIndexOf("\n", start - 1) + 1;
    newText = ta.value.substring(0, lineStart) + f.prefix + ta.value.substring(lineStart);
    newStart = start + f.prefix.length;
    newEnd = end + f.prefix.length;
  } else if (f.block) {
    const inner = selected || "your code here";
    const replacement = f.block + inner + f.end;
    newText = ta.value.substring(0, start) + replacement + ta.value.substring(end);
    newStart = start + f.block.length;
    newEnd = newStart + inner.length;
  } else if (f.wrap) {
    const wrapEnd = f.wrapEnd || f.wrap;
    const inner = selected || f.placeholder || "text";
    const replacement = f.wrap + inner + wrapEnd;
    newText = ta.value.substring(0, start) + replacement + ta.value.substring(end);
    newStart = start + f.wrap.length;
    newEnd = newStart + inner.length;
  }

  ta.value = newText;
  ta.focus();
  ta.setSelectionRange(newStart, newEnd);
  scheduleSave();
  renderPreview();
  updateStats();
}

// ─── Stats bar ────────────────────────────────────────────────────────────
function updateStats() {
  const text = els.textarea.value;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  els.wordCount.textContent = `${words} word${words !== 1 ? "s" : ""}`;
  els.charCount.textContent = `${text.length} chars`;
  els.lineCount.textContent = `${text.split("\n").length} lines`;
}

// ─── Search ───────────────────────────────────────────────────────────────
let searchDebounce = null;
function handleSearch(q) {
  clearTimeout(searchDebounce);
  if (!q) {
    showNoteList();
    return;
  }
  searchDebounce = setTimeout(async () => {
    try {
      const results = await api.get(`/api/search?q=${encodeURIComponent(q)}`);
      renderSearchResults(results, q);
    } catch (e) {
      console.error("Search error", e);
    }
  }, 250);
}

// F2: build highlighted search snippet using DOM methods — no innerHTML with user data
function buildHighlightedContext(container, text, query) {
  if (!query || !text) { container.textContent = text; return; }
  const lower = text.toLowerCase();
  const lowerQ = query.toLowerCase();
  let lastIdx = 0, pos;
  while ((pos = lower.indexOf(lowerQ, lastIdx)) !== -1) {
    if (pos > lastIdx) {
      container.appendChild(document.createTextNode(text.slice(lastIdx, pos)));
    }
    const mark = document.createElement("mark");
    mark.textContent = text.slice(pos, pos + query.length);
    container.appendChild(mark);
    lastIdx = pos + query.length;
  }
  if (lastIdx < text.length) {
    container.appendChild(document.createTextNode(text.slice(lastIdx)));
  }
}

function renderSearchResults(results, q) {
  els.noteListPanel.classList.add("hidden");
  els.searchPanel.classList.remove("hidden");
  els.searchResults.innerHTML = "";

  if (results.length === 0) {
    // F2: query is user-supplied — use textContent, never innerHTML
    const noRes = document.createElement("div");
    noRes.className = "no-results";
    noRes.textContent = `No results for “${q}”`;
    els.searchResults.appendChild(noRes);
    return;
  }

  results.forEach(r => {
    const item = document.createElement("div");
    item.className = "search-result-item";

    // F2: title + context come from note content — use DOM methods throughout
    const titleDiv = document.createElement("div");
    titleDiv.className = "sr-title";
    titleDiv.textContent = r.title;

    const ctxDiv = document.createElement("div");
    ctxDiv.className = "sr-context";
    buildHighlightedContext(ctxDiv, r.contexts[0] || "", q);

    item.appendChild(titleDiv);
    item.appendChild(ctxDiv);
    item.addEventListener("click", () => {
      openNote(r.name);
      showNoteList();
      els.searchInput.value = "";
    });
    els.searchResults.appendChild(item);
  });
}

function showNoteList() {
  els.noteListPanel.classList.remove("hidden");
  els.searchPanel.classList.add("hidden");
  state.selectedTag = null;
  renderNoteList(state.notes);
}

// ─── Keyboard shortcuts ───────────────────────────────────────────────────
document.addEventListener("keydown", e => {
  const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && e.key === "n") { e.preventDefault(); openNewNoteModal(); }
  if (ctrl && e.key === "k") { e.preventDefault(); els.searchInput.focus(); els.searchInput.select(); }
  if (ctrl && e.key === "g") { e.preventDefault(); NoteGraph.openFull(); }
  if (ctrl && e.key === "s") { e.preventDefault(); saveCurrentNote(); }
  if (ctrl && e.key === "b" && state.currentNote) { e.preventDefault(); applyFormat("bold"); }
  if (ctrl && e.key === "i" && state.currentNote) { e.preventDefault(); applyFormat("italic"); }
  if (e.key === "Escape") {
    document.querySelectorAll(".modal:not(.hidden)").forEach(m => m.classList.add("hidden"));
    if (!$("tutorial-overlay").classList.contains("hidden")) {
      $("tutorial-overlay").classList.add("hidden");
    }
  }
});

// ─── Tab key in textarea ──────────────────────────────────────────────────
els.textarea.addEventListener("keydown", e => {
  if (e.key === "Tab") {
    e.preventDefault();
    const start = els.textarea.selectionStart;
    const val = els.textarea.value;
    els.textarea.value = val.substring(0, start) + "  " + val.substring(start);
    els.textarea.selectionStart = els.textarea.selectionEnd = start + 2;
  }
  // Auto-close [[
  if (e.key === "[") {
    const start = els.textarea.selectionStart;
    const val = els.textarea.value;
    if (val[start - 1] === "[") {
      e.preventDefault();
      els.textarea.value = val.substring(0, start) + "[[" + val.substring(start);
      // position cursor between brackets, but we already typed one [
      // Let's just insert ]] after
      const pos = start + 1; // after the second [
      els.textarea.value = val.substring(0, start - 1) + "[[" + "]]" + val.substring(start);
      els.textarea.selectionStart = els.textarea.selectionEnd = start + 1;
    }
  }
});

// ─── Helper ───────────────────────────────────────────────────────────────
function formatDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
    + " " + d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

// ─── Event wiring ─────────────────────────────────────────────────────────
$("btn-new-note").addEventListener("click", openNewNoteModal);
$("splash-new-note").addEventListener("click", openNewNoteModal);
$("splash-tutorial").addEventListener("click", () => NoteVaultTutorial.start());
$("btn-graph").addEventListener("click", () => NoteGraph.openFull());
$("btn-expand-graph").addEventListener("click", () => NoteGraph.openFull());
$("btn-tutorial").addEventListener("click", () => NoteVaultTutorial.start());
$("btn-toggle-view").addEventListener("click", toggleViewMode);
$("btn-rename").addEventListener("click", openRenameModal);
$("btn-delete").addEventListener("click", deleteCurrentNote);

// New note modal
$("new-note-confirm").addEventListener("click", createNote);
$("new-note-cancel").addEventListener("click", closeNewNoteModal);
$("new-note-close").addEventListener("click", closeNewNoteModal);
$("new-note-overlay").addEventListener("click", closeNewNoteModal);
$("new-note-name").addEventListener("keydown", e => { if (e.key === "Enter") createNote(); });

// Rename modal
$("rename-confirm").addEventListener("click", renameNote);
$("rename-cancel").addEventListener("click", () => $("rename-modal").classList.add("hidden"));
$("rename-close").addEventListener("click", () => $("rename-modal").classList.add("hidden"));
$("rename-overlay").addEventListener("click", () => $("rename-modal").classList.add("hidden"));
$("rename-input").addEventListener("keydown", e => { if (e.key === "Enter") renameNote(); });

// Toolbar format buttons
document.querySelectorAll(".fmt-btn").forEach(btn => {
  btn.addEventListener("click", () => applyFormat(btn.dataset.format));
});

// Textarea: live preview + auto-save
els.textarea.addEventListener("input", () => {
  renderPreview();
  updateStats();
  scheduleSave();
});

// Search
els.searchInput.addEventListener("input", e => handleSearch(e.target.value.trim()));
els.searchClear.addEventListener("click", () => {
  els.searchInput.value = "";
  showNoteList();
  els.searchInput.focus();
});

// Collapsible sections
document.querySelectorAll(".collapsible").forEach(header => {
  const targetId = header.dataset.target;
  const target = $(targetId);
  const chevron = header.querySelector(".chevron");
  header.addEventListener("click", () => {
    const collapsed = target.style.display === "none";
    target.style.display = collapsed ? "" : "none";
    chevron?.classList.toggle("open", collapsed);
  });
});

// Graph close
$("graph-close").addEventListener("click", () => $("graph-modal").classList.add("hidden"));
$("graph-overlay").addEventListener("click", () => $("graph-modal").classList.add("hidden"));

// ─── Init ─────────────────────────────────────────────────────────────────
(async () => {
  await loadNotes();

  // Auto-open first note if exists
  if (state.notes.length > 0) {
    await openNote(state.notes[0].name);
  }

  // Show tutorial on very first visit
  if (!localStorage.getItem("notevault_toured")) {
    setTimeout(() => NoteVaultTutorial.start(), 600);
  }
})();
