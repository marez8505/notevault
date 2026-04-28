/**
 * NoteVault — Graph Visualization (D3.js v7)
 * Full-screen graph view + compact local graph in right panel
 */

const NoteGraph = (() => {
  // Tag → color palette
  const TAG_COLORS = [
    "#7c3aed", "#89b4fa", "#a6e3a1", "#f9e2af",
    "#f5c2e7", "#94e2d5", "#cba6f7", "#fab387",
  ];
  const tagColorMap = {};
  let tagColorIdx = 0;

  function tagColor(tag) {
    if (!tag) return "#585b70";
    if (!tagColorMap[tag]) {
      tagColorMap[tag] = TAG_COLORS[tagColorIdx % TAG_COLORS.length];
      tagColorIdx++;
    }
    return tagColorMap[tag];
  }

  function nodeColor(node, colorByTag) {
    if (!colorByTag || !node.tags || node.tags.length === 0) return "#7c3aed";
    return tagColor(node.tags[0]);
  }

  // ── Full Graph ─────────────────────────────────────────────────────────
  async function openFull() {
    const modal = document.getElementById("graph-modal");
    modal.classList.remove("hidden");
    await renderFull();
  }

  async function renderFull() {
    const svgEl = document.getElementById("main-graph");
    const tooltip = document.getElementById("graph-tooltip");
    svgEl.innerHTML = "";

    let data;
    try {
      // F7: include session cookie; handle 401 (unauthenticated) explicitly
      const resp = await fetch("/api/graph", { credentials: "same-origin" });
      if (resp.status === 401) { window.location.href = "/login"; return; }
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      data = await resp.json();
    } catch (e) {
      svgEl.parentElement.innerHTML = '<p style="color:var(--red);padding:20px">Failed to load graph data.</p>';
      return;
    }

    const showOrphans = document.getElementById("graph-show-orphans").checked;
    const colorByTag = document.getElementById("graph-show-tags").checked;
    const filterText = document.getElementById("graph-filter").value.toLowerCase();

    // Filter nodes
    let nodes = data.nodes.filter(n => {
      if (filterText && !n.id.toLowerCase().includes(filterText) &&
          !n.title?.toLowerCase().includes(filterText)) return false;
      if (!showOrphans) {
        const hasEdge = data.edges.some(e => e.source === n.id || e.target === n.id);
        if (!hasEdge) return false;
      }
      return true;
    });

    const nodeIds = new Set(nodes.map(n => n.id));
    let links = data.edges
      .filter(e => nodeIds.has(e.source) && nodeIds.has(e.target))
      .map(e => ({ source: e.source, target: e.target }));

    const rect = svgEl.getBoundingClientRect();
    const W = rect.width || 800;
    const H = rect.height || 600;

    const svg = d3.select(svgEl)
      .attr("viewBox", `0 0 ${W} ${H}`);

    // Zoom
    const g = svg.append("g");
    svg.call(d3.zoom()
      .scaleExtent([0.1, 4])
      .on("zoom", e => g.attr("transform", e.transform))
    );

    // Simulation
    const sim = d3.forceSimulation(nodes)
      .force("link", d3.forceLink(links).id(d => d.id).distance(80).strength(0.3))
      .force("charge", d3.forceManyBody().strength(-200))
      .force("center", d3.forceCenter(W / 2, H / 2))
      .force("collide", d3.forceCollide(20));

    // Links
    const link = g.append("g")
      .selectAll("line")
      .data(links)
      .join("line")
      .attr("stroke", "#45475a")
      .attr("stroke-width", 1.5)
      .attr("stroke-opacity", 0.6);

    // Nodes
    const node = g.append("g")
      .selectAll("g")
      .data(nodes)
      .join("g")
      .attr("cursor", "pointer")
      .call(d3.drag()
        .on("start", (e, d) => { if (!e.active) sim.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y; })
        .on("drag", (e, d) => { d.fx = e.x; d.fy = e.y; })
        .on("end", (e, d) => { if (!e.active) sim.alphaTarget(0); d.fx = null; d.fy = null; })
      );

    // Node circle
    node.append("circle")
      .attr("r", d => 6 + Math.min(d.link_count * 1.5, 12))
      .attr("fill", d => nodeColor(d, colorByTag))
      .attr("stroke", "#1e1e2e")
      .attr("stroke-width", 2)
      .attr("opacity", 0.9);

    // Node label
    node.append("text")
      .attr("dy", d => -(8 + Math.min(d.link_count * 1.5, 12)))
      .attr("text-anchor", "middle")
      .attr("fill", "#cdd6f4")
      .attr("font-size", 11)
      .attr("font-family", "-apple-system, sans-serif")
      .attr("pointer-events", "none")
      .text(d => (d.title || d.id).length > 20 ? (d.title || d.id).slice(0, 18) + "…" : (d.title || d.id));

    // Hover tooltip
    node.on("mouseover", (e, d) => {
      // F4: node titles come from user-created note names — build via DOM methods
      tooltip.classList.remove("hidden");
      tooltip.textContent = "";
      const strong = document.createElement("strong");
      strong.textContent = d.title || d.id;
      tooltip.appendChild(strong);
      tooltip.appendChild(document.createElement("br"));
      const meta = document.createElement("span");
      meta.style.cssText = "color:var(--subtext);font-size:11px";
      meta.textContent = `${d.link_count} link${d.link_count !== 1 ? "s" : ""}` +
        (d.tags?.length ? " · " + d.tags.map(t => "#" + t).join(" ") : "");
      tooltip.appendChild(meta);
    })
    .on("mousemove", e => {
      const rect = svgEl.getBoundingClientRect();
      tooltip.style.left = (e.clientX - rect.left + 12) + "px";
      tooltip.style.top = (e.clientY - rect.top + 12) + "px";
    })
    .on("mouseout", () => tooltip.classList.add("hidden"));

    // Click → open note
    node.on("click", (e, d) => {
      document.getElementById("graph-modal").classList.add("hidden");
      if (typeof openNote === "function") openNote(d.id);
    });

    // Tick
    sim.on("tick", () => {
      link
        .attr("x1", d => d.source.x).attr("y1", d => d.source.y)
        .attr("x2", d => d.target.x).attr("y2", d => d.target.y);
      node.attr("transform", d => `translate(${d.x},${d.y})`);
    });

    // Re-render on filter changes
    document.getElementById("graph-show-orphans").onchange = renderFull;
    document.getElementById("graph-show-tags").onchange = renderFull;
    let filterTimer;
    document.getElementById("graph-filter").oninput = (e) => {
      clearTimeout(filterTimer);
      filterTimer = setTimeout(renderFull, 300);
    };
  }

  // ── Local Graph (right panel) ──────────────────────────────────────────
  function renderLocal(currentId, links, backlinks) {
    const svgEl = document.getElementById("local-graph");
    svgEl.innerHTML = "";

    const W = svgEl.clientWidth || 220;
    const H = 180;
    svgEl.setAttribute("viewBox", `0 0 ${W} ${H}`);

    // Build mini graph: current node + neighbors
    const neighborIds = new Set([...links, ...backlinks]);
    const nodes = [
      { id: currentId, isCurrent: true },
      ...[...neighborIds].map(id => ({ id, isCurrent: false })),
    ];

    const linkData = [
      ...links.filter(l => neighborIds.has(l)).map(l => ({ source: currentId, target: l, dir: "out" })),
      ...backlinks.filter(b => neighborIds.has(b)).map(b => ({ source: b, target: currentId, dir: "in" })),
    ];

    const svg = d3.select(svgEl);
    const g = svg.append("g");

    const sim = d3.forceSimulation(nodes)
      .force("link", d3.forceLink(linkData).id(d => d.id).distance(50).strength(0.5))
      .force("charge", d3.forceManyBody().strength(-80))
      .force("center", d3.forceCenter(W / 2, H / 2))
      .alphaDecay(0.04);

    const link = g.append("g")
      .selectAll("line")
      .data(linkData)
      .join("line")
      .attr("stroke", d => d.dir === "in" ? "#89b4fa" : "#7c3aed")
      .attr("stroke-width", 1.2)
      .attr("stroke-opacity", 0.7)
      .attr("marker-end", d => d.dir === "out" ? "url(#arrow-out)" : "url(#arrow-in)");

    // Arrow markers
    const defs = svg.append("defs");
    defs.append("marker").attr("id", "arrow-out")
      .attr("viewBox", "0 -5 10 10").attr("refX", 12).attr("refY", 0)
      .attr("markerWidth", 5).attr("markerHeight", 5).attr("orient", "auto")
      .append("path").attr("d", "M0,-5L10,0L0,5").attr("fill", "#7c3aed");
    defs.append("marker").attr("id", "arrow-in")
      .attr("viewBox", "0 -5 10 10").attr("refX", 12).attr("refY", 0)
      .attr("markerWidth", 5).attr("markerHeight", 5).attr("orient", "auto")
      .append("path").attr("d", "M0,-5L10,0L0,5").attr("fill", "#89b4fa");

    const node = g.append("g")
      .selectAll("g")
      .data(nodes)
      .join("g")
      .attr("cursor", d => d.isCurrent ? "default" : "pointer");

    node.append("circle")
      .attr("r", d => d.isCurrent ? 10 : 6)
      .attr("fill", d => d.isCurrent ? "#7c3aed" : "#45475a")
      .attr("stroke", d => d.isCurrent ? "#cba6f7" : "#585b70")
      .attr("stroke-width", 1.5);

    node.append("text")
      .attr("dy", d => -(d.isCurrent ? 14 : 10))
      .attr("text-anchor", "middle")
      .attr("fill", d => d.isCurrent ? "#cdd6f4" : "#a6adc8")
      .attr("font-size", d => d.isCurrent ? 10 : 9)
      .attr("pointer-events", "none")
      .text(d => {
        const n = d.id.length > 14 ? d.id.slice(0, 12) + "…" : d.id;
        return n;
      });

    node.filter(d => !d.isCurrent)
      .on("click", (e, d) => {
        if (typeof openNote === "function") openNote(d.id);
      });

    sim.on("tick", () => {
      link
        .attr("x1", d => d.source.x).attr("y1", d => d.source.y)
        .attr("x2", d => d.target.x).attr("y2", d => d.target.y);
      node.attr("transform", d => `translate(${d.x},${d.y})`);
    });
  }

  return { openFull, renderLocal };
})();
