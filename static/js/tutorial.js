/**
 * NoteVault — Interactive Tutorial
 * Step-by-step guided tour of all major features.
 */

const NoteVaultTutorial = (() => {
  const STEPS = [
    {
      icon: "🗃️",
      title: "Welcome to NoteVault!",
      body: "NoteVault is your personal knowledge base — inspired by Obsidian. You write notes in Markdown, connect them with links, and visualize how your ideas relate. This tour walks you through every feature in about 2 minutes.",
      tip: null,
    },
    {
      icon: "📋",
      title: "The Layout",
      body: "NoteVault has three panels:\n\n• Left sidebar — your note list, search bar, and tag cloud\n• Center — the note editor and live preview\n• Right panel — tags, outgoing links, and backlinks for the current note",
      tip: "💡 Drag the window wider if the panels feel cramped.",
    },
    {
      icon: "✏️",
      title: "Creating a Note",
      body: "Click the + button in the top-left sidebar, or press Ctrl+N. Type a name (e.g. \"My First Note\") and press Enter. The note opens instantly in the editor, pre-filled with a heading.",
      tip: "Shortcut: Ctrl + N",
    },
    {
      icon: "📝",
      title: "Writing in Markdown",
      body: "Notes use Markdown — a simple formatting language. The left pane is your editor; the right pane shows a live preview. Use the toolbar buttons for common formatting.",
      tip: `# Heading 1\n**bold**   _italic_   ~~strikethrough~~\n- bullet list\n1. numbered list\n- [ ] checkbox item\n\`inline code\`\n\`\`\`python\ncode block\n\`\`\`\n> blockquote`,
    },
    {
      icon: "🔗",
      title: "Linking Notes Together",
      body: "This is NoteVault's superpower. Type [[Note Name]] to create a link to another note. In preview mode the link is clickable. The ⟦⟧ toolbar button inserts a link wrapper automatically.",
      tip: `Type: [[Getting Started]]  ← links to that note\n\nAlias:  [[Note Name|custom label]]\n\nBroken links (note doesn't exist yet) appear greyed out.`,
    },
    {
      icon: "#️⃣",
      title: "Tagging Your Notes",
      body: "Add #tags anywhere in a note to categorize it. Tags appear in the right panel and the sidebar tag cloud. Click any tag to filter the note list to only notes with that tag.",
      tip: `Examples:  #programming   #idea   #todo\n\nTags are case-insensitive and can contain letters, numbers, and hyphens.`,
    },
    {
      icon: "🔍",
      title: "Searching",
      body: "Click the search bar or press Ctrl+K. As you type, NoteVault searches note titles and full content in real time. Results are ranked by relevance and show matching context snippets.",
      tip: "Shortcut: Ctrl + K  →  start typing immediately",
    },
    {
      icon: "🕸️",
      title: "Graph View",
      body: "Press Ctrl+G (or the graph icon in the sidebar) to open the Graph View. Every note is a node; [[links]] between notes become edges. You can:\n\n• Drag nodes to rearrange\n• Click a node to open that note\n• Filter by name\n• Toggle orphan nodes",
      tip: "The right panel also shows a compact 'Local Graph' for the current note.",
    },
    {
      icon: "↩️",
      title: "Backlinks",
      body: "The right panel shows which other notes link TO the current one. This is called a backlink. As your vault grows, backlinks help you discover unexpected connections between ideas.",
      tip: "Note A links to Note B → Note B shows Note A as a backlink.",
    },
    {
      icon: "💾",
      title: "Auto-Save & Keyboard Shortcuts",
      body: "NoteVault auto-saves every 1.5 seconds after you stop typing. The save status is shown in the toolbar. You can also press Ctrl+S to save instantly.",
      tip: `Ctrl+N   → New note\nCtrl+K   → Search\nCtrl+G   → Graph view\nCtrl+S   → Save now\nCtrl+B   → Bold\nCtrl+I   → Italic\nEsc      → Close modals`,
    },
    {
      icon: "🎉",
      title: "You're all set!",
      body: "That's everything! Start by opening the sample notes in the sidebar to see links, tags, and the graph in action. Then create your own notes and build your personal knowledge base.",
      tip: null,
    },
  ];

  let currentStep = 0;
  const overlay = () => document.getElementById("tutorial-overlay");
  const card = () => document.getElementById("tutorial-card");

  function render() {
    const step = STEPS[currentStep];
    const total = STEPS.length;

    // Progress bar
    document.getElementById("tutorial-progress-bar").style.width =
      `${((currentStep + 1) / total) * 100}%`;

    // Step label
    document.getElementById("tutorial-step-label").textContent =
      `Step ${currentStep + 1} of ${total}`;

    // Content
    document.getElementById("tutorial-icon").textContent = step.icon;
    document.getElementById("tutorial-title").textContent = step.title;

    // Body — convert newline to <br>
    const bodyEl = document.getElementById("tutorial-body");
    bodyEl.innerHTML = step.body
      .replace(/\n\n/g, "<br><br>")
      .replace(/\n•/g, "<br>•")
      .replace(/\n/g, "<br>");

    // Tip
    const tipEl = document.getElementById("tutorial-tip");
    if (step.tip) {
      tipEl.classList.remove("hidden");
      tipEl.innerHTML = step.tip.replace(/\n/g, "<br>");
    } else {
      tipEl.classList.add("hidden");
    }

    // Buttons
    const prevBtn = document.getElementById("tutorial-prev");
    const nextBtn = document.getElementById("tutorial-next");
    prevBtn.style.visibility = currentStep === 0 ? "hidden" : "visible";
    nextBtn.textContent = currentStep === total - 1 ? "Finish ✓" : "Next →";
  }

  function start() {
    currentStep = 0;
    render();
    overlay().classList.remove("hidden");
  }

  function next() {
    if (currentStep < STEPS.length - 1) {
      currentStep++;
      render();
    } else {
      finish();
    }
  }

  function prev() {
    if (currentStep > 0) {
      currentStep--;
      render();
    }
  }

  function finish() {
    overlay().classList.add("hidden");
    localStorage.setItem("notevault_toured", "1");
    if (typeof toast === "function") {
      toast("Tour complete — happy note-taking! 🎉", "success", 3000);
    }
  }

  // Wire up buttons
  document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("tutorial-next").addEventListener("click", next);
    document.getElementById("tutorial-prev").addEventListener("click", prev);
    document.getElementById("tutorial-skip").addEventListener("click", finish);
    document.getElementById("tutorial-backdrop").addEventListener("click", finish);
  });

  return { start };
})();
