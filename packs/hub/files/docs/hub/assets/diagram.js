/*!
 * Project hub diagram kit — diagram.js (managed by dev-kit, hub pack)
 * Renders JSON diagram specs into inline, theme-aware, accessible SVG. No network, no dependencies.
 *
 * ── Usage ────────────────────────────────────────────────────────────────────────────
 *   <link rel="stylesheet" href="../assets/diagram.css">
 *   <figure class="diagram">
 *     <script type="application/json" class="diagram-spec">{ …spec… }</script>
 *   </figure>
 *   <script src="../assets/diagram.js"></script>          (once, at the end of <body>)
 *
 *   The renderer adds to the figure: a keyboard-focusable, horizontally scrollable frame with
 *   the SVG (role="img", generated <title>/<desc> listing every group, node and connection),
 *   then the legend, then the numbered steps. The spec <script> stays in place (inert), so the
 *   page source is the diagram's source. Invalid JSON shows an error box instead of a diagram.
 *
 * ── Spec ─────────────────────────────────────────────────────────────────────────────
 *   Coordinates and sizes are GRID UNITS (default grid = 10 px). Decimals are fine.
 *   {
 *     "title":  "Request path",                       // → <title>, required
 *     "summary":"One sentence for screen readers",    // → start of <desc>
 *     "grid": 10, "width": 120, "height": 60,         // canvas in grid units; omitted → fitted to content
 *     "minWidth": 880,                                // px; below this the frame scrolls (default 0.72 × width)
 *
 *     "layout": "flow" | "grid" | { … },              // OPTIONAL auto layout — see below. Without it every
 *                                                     //   node needs x/y/w/h (manual layout).
 *     "lanes":  [ { "id": "team", "label": "Team", "tone": "blue", "icon": "users" } ],  // flow layout only
 *
 *     "zones": [ {                                    // tinted groups, drawn first (parents before children)
 *        "id": "cloud", "label": "Hosting", "icon": "cloud",
 *        "tone": "green",                             // blue|green|violet|amber|rose|teal|slate
 *        "x": 31, "y": 3, "w": 61, "h": 69,           // manual position …
 *        "contains": ["api", "db"], "pad": 2,         // … or fitted around these node/zone ids
 *        "note": "3 services",                        // optional muted text, top-right inside
 *        "parent": "cloud", "variant": "inner"        // nested one level: card fill, dashed outline
 *     } ],
 *     "nodes": [ {
 *        "id": "api", "x": 4, "y": 42, "w": 20, "h": 9,   // x/y omitted → placed by "layout"
 *        "icon": "server", "title": "API", "subtitle": "one line or two",
 *        "tone": "blue",                              // default: tone of the smallest zone/lane containing it
 *        "lane": "team", "rank": 2,                   // flow layout: lane id; force the column (row in TB)
 *        "col": 0, "row": 1,                          // grid layout: cell (default: next free cell)
 *        "badge": "beta" | { "text": "…", "tone": "amber" },   // pill on the top-right corner
 *        "layout": "row" | "stack",                   // row: icon left of text (default); stack: subtitle below
 *        "dashed": true                               // inactive / optional component
 *     } ],
 *     "edges": [ {
 *        "from": "api", "to": "db",                   // node, zone or lane ids
 *        "fromSide": "right", "toSide": "left",       // top|right|bottom|left (default: from geometry)
 *        "fromPos": 0.5, "toPos": 0.5,                // 0…1 along that side (default: auto-aligned)
 *        "via": [[28, 47], [28, 14]],                 // optional waypoints (grid units); corners added
 *        "mid": 28,                                   // optional x (or y) of the middle leg of an elbow
 *        "label": "HTTPS", "labelAt": 0.5,            // label pill; default sits on the longest leg
 *        "step": 1,                                   // numbered badge (combined with label when both set)
 *        "style": "solid" | "dashed",
 *        "tone": "flow" | "neutral" | <palette tone>, // default: "flow" when step is set, else "neutral"
 *        "arrow": "end" | "both" | "none",
 *        "back": true                                 // flow layout: ignore this edge when ranking (loops)
 *     } ],
 *     "notes":  [ { "x": 4, "y": 60, "w": 20, "text": "…", "align": "start|middle|end" } ],
 *     "legend": [ { "kind": "line", "label": "…", "style": "dashed", "tone": "flow", "step": true },
 *                 { "kind": "zone", "label": "…", "tone": "amber" }, { "kind": "node", "label": "…" } ],
 *     "stepsTitle": "How a request runs",
 *     "steps":  [ "plain text", { "title": "Bold lead", "text": "rest of the sentence" } ]
 *   }
 *
 * ── Auto layout ──────────────────────────────────────────────────────────────────────
 *   "flow"  — nodes are ranked along the edges (longest path from the sources; cycles are broken
 *             at the first edge that closes one, or mark it "back": true). Ranks become columns
 *             ("direction": "LR", default) or rows ("TB"). With "lanes", each node's "lane" puts it
 *             in a band (LR: horizontal bands; TB: vertical columns) and every lane is drawn as a
 *             zone. Nodes sharing a rank and lane stack in declaration order, centred.
 *   "grid"  — nodes fill a grid "columns" wide in declaration order, or at their "col"/"row".
 *   Options: { "type": "flow"|"grid", "direction": "LR"|"TB", "columns": 3, "nodeW": 20,
 *              "nodeH": 8, "gapX": 9, "gapY": 3, "margin": 3, "laneGap": 3 }
 *   Zones with "contains" are fitted after layout, so groups work with every layout.
 *   Manual layout gives the best result for a dense diagram; auto layout is for quick, small ones.
 *
 *   Steps render as an ordered list under the figure; number them to match edge "step" values.
 *   Icons: see ICONS below, or HubDiagram.icons() in the browser console.
 *
 * ── Licence note ─────────────────────────────────────────────────────────────────────
 *   Icon geometry follows Lucide (https://lucide.dev, ISC licence, © Lucide Contributors;
 *   portions © Cole Bemis, MIT, from Feather). A few glyphs are drawn for this kit in the same
 *   24 × 24 round-cap stroke style.
 */
(function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var TONES = ['blue', 'green', 'violet', 'amber', 'rose', 'teal', 'slate'];

  /* ── Icons: inner markup for a 24×24 viewBox, stroke-only ─────────────────────────── */
  var ICONS = {
    browser: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M2 9h20"/><path d="M6 6.5h.01"/><path d="M9 6.5h.01"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
    server: '<rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><path d="M6 6h.01"/><path d="M6 18h.01"/>',
    database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/>',
    cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
    bucket: '<ellipse cx="12" cy="5.5" rx="8" ry="2.5"/><path d="M4 5.5l1.7 13.1A2.5 2.5 0 0 0 8.2 21h7.6a2.5 2.5 0 0 0 2.5-2.4L20 5.5"/><path d="M6 11c3.5 1.3 8.5 1.3 12 0"/>',
    harddrive: '<path d="M22 12H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/><path d="M6 16h.01"/><path d="M10 16h.01"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
    shieldcheck: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
    key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    git: '<path d="M6 3v12"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>',
    merge: '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7"/><path d="M6 9v12"/>',
    ci: '<rect x="3" y="3" width="8" height="8" rx="2"/><path d="M7 11v4a2 2 0 0 0 2 2h4"/><rect x="13" y="13" width="8" height="8" rx="2"/>',
    box: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    package: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/><path d="m7.5 4.27 9 5.15"/>',
    layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
    queue: '<rect x="2" y="5" width="5" height="14" rx="1.5"/><rect x="9.5" y="5" width="5" height="14" rx="1.5"/><path d="M17 12h5"/><path d="m19.5 9.5 2.5 2.5-2.5 2.5"/>',
    sparkles: '<path d="M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.14-1.58a.5.5 0 0 1 0-.96L8.5 9.94A2 2 0 0 0 9.94 8.5l1.58-6.14a.5.5 0 0 1 .96 0l1.58 6.14a2 2 0 0 0 1.44 1.44l6.14 1.58a.5.5 0 0 1 0 .96l-6.14 1.58a2 2 0 0 0-1.44 1.44l-1.58 6.14a.5.5 0 0 1-.96 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/>',
    bot: '<path d="M12 8V4H8"/><rect x="4" y="8" width="16" height="12" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>',
    calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 10h18"/>',
    exchange: '<path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/>',
    card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    phone: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
    file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>',
    filecode: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="m10 13-2 2 2 2"/><path d="m14 17 2-2-2-2"/>',
    chart: '<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    settings: '<path d="M21 4h-7"/><path d="M10 4H3"/><path d="M21 12h-9"/><path d="M8 12H3"/><path d="M21 20h-5"/><path d="M12 20H3"/><path d="M14 2v4"/><path d="M8 10v4"/><path d="M16 18v4"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    code: '<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/>',
    terminal: '<path d="m4 17 6-6-6-6"/><path d="M12 19h8"/>',
    route: '<rect x="16" y="16" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="9" y="2" width="6" height="6" rx="1"/><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3"/><path d="M12 12V8"/>',
    filter: '<path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z"/>',
    check: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
    cpu: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6" rx="1"/><path d="M15 2v2"/><path d="M15 20v2"/><path d="M2 15h2"/><path d="M2 9h2"/><path d="M20 15h2"/><path d="M20 9h2"/><path d="M9 2v2"/><path d="M9 20v2"/>',
    zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
    gauge: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    dashboard: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
    book: '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
    message: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
    list: '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
    eye: '<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>',
    webhook: '<path d="M18 16.98h-5.99c-1.1 0-1.95.94-2.48 1.9A4 4 0 0 1 2 17c.01-.7.2-1.4.57-2"/><path d="m6 17 3.13-5.78c.53-.97.1-2.18-.5-3.1a4 4 0 1 1 6.89-4.06"/><path d="m12 6 3.13 5.73C15.66 12.7 16.9 13 18 13a4 4 0 0 1 0 8"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
    pen: '<path d="M12 20h9"/><path d="M16.38 3.62a1 1 0 0 1 3 3L7.37 18.64a2 2 0 0 1-.85.5l-2.87.84a.5.5 0 0 1-.62-.62l.84-2.87a2 2 0 0 1 .5-.85z"/>',
    palette: '<circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.44-.18-.84-.44-1.13-.29-.29-.44-.65-.44-1.13a1.64 1.64 0 0 1 1.67-1.67h2c3.05 0 5.55-2.5 5.55-5.55C21.97 6.01 17.46 2 12 2z"/>',
    flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
    play: '<circle cx="12" cy="12" r="10"/><path d="m10 8 6 4-6 4Z"/>'
  };

  /* ── Small helpers ───────────────────────────────────────────────────────────────── */
  function el(name, attrs, parent) {
    var n = document.createElementNS(NS, name);
    if (attrs) for (var k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function r1(v) { return Math.round(v * 10) / 10; }
  function toneOf(t) { return TONES.indexOf(t) >= 0 ? t : null; }
  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }

  var measureCtx = null;
  function family() {
    var f = getComputedStyle(document.body || document.documentElement).fontFamily;
    return f || 'system-ui, sans-serif';
  }
  function textWidth(str, size, weight) {
    if (!measureCtx) { measureCtx = document.createElement('canvas').getContext('2d'); }
    measureCtx.font = (weight || 400) + ' ' + size + 'px ' + family();
    return measureCtx.measureText(String(str)).width;
  }
  /* Greedy word wrap; ellipsis on the last allowed line. */
  function wrap(str, size, weight, maxW, maxLines) {
    if (!str || !(maxLines >= 1)) return [];
    var words = String(str).split(/\s+/), lines = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var tryLine = cur ? cur + ' ' + words[i] : words[i];
      if (textWidth(tryLine, size, weight) <= maxW || !cur) cur = tryLine;
      else { lines.push(cur); cur = words[i]; }
    }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      var last = lines[maxLines - 1];
      while (last.length > 1 && textWidth(last + '…', size, weight) > maxW) last = last.slice(0, -1);
      lines[maxLines - 1] = last.replace(/[\s·,]+$/, '') + '…';
    }
    return lines;
  }
  function addText(parent, x, y, str, cls, anchor) {
    var t = el('text', { x: r1(x), y: r1(y), 'class': cls, 'text-anchor': anchor || null }, parent);
    t.textContent = str;
    return t;
  }
  function icon(parent, name, cx, cy, size, cls) {
    var markup = ICONS[name] || ICONS.box;
    var s = size / 24;
    var g = el('g', { 'class': 'dg-icon ' + (cls || ''), transform: 'translate(' + r1(cx - size / 2) + ' ' + r1(cy - size / 2) + ') scale(' + s + ')', 'stroke-width': r1(Math.min(2.4, 1.75 / s)), 'aria-hidden': 'true' }, parent);
    g.innerHTML = markup;
    return g;
  }
  function baseline(top, lh, size) { return top + (lh + size * 0.72) / 2; }

  /* ── Auto layout (mutates a copy of the spec; manual coordinates are kept) ─────────── */
  function applyLayout(spec) {
    var L = spec.layout;
    var nodes = spec.nodes || (spec.nodes = []);
    spec.zones = spec.zones || [];
    if (L) {
      if (typeof L === 'string') L = { type: L };
      var type = L.type || 'flow';
      var dir = String(L.direction || 'LR').toUpperCase() === 'TB' ? 'TB' : 'LR';
      var NW = num(L.nodeW, 20), NH = num(L.nodeH, 8);
      var GX = num(L.gapX, dir === 'LR' ? 9 : 4), GY = num(L.gapY, dir === 'LR' ? 3 : 5);
      var M = num(L.margin, 3), LG = num(L.laneGap, 3);
      nodes.forEach(function (n) { n.w = num(n.w, NW); n.h = num(n.h, NH); });
      if (type === 'grid') layoutGrid(nodes, num(L.columns, 3), NW, NH, GX, GY, M);
      else layoutFlow(spec, nodes, dir, NW, NH, GX, GY, M, LG);
    }
    fitZones(spec);
    if (L) { /* keep fitted groups (and their label tabs) inside the canvas */
      var m0 = num(L.margin, 3), minX = Infinity, minY = Infinity;
      nodes.concat(spec.zones).forEach(function (s) {
        if (s.x == null) return;
        minX = Math.min(minX, s.x); minY = Math.min(minY, s.y - (s.label ? 1.5 : 0));
      });
      var dx = minX < m0 ? m0 - minX : 0, dy = minY < m0 - 1 ? m0 - 1 - minY : 0;
      if (dx || dy) nodes.concat(spec.zones).forEach(function (s) { if (s.x != null) { s.x += dx; s.y += dy; } });
    }
    if (spec.width == null || spec.height == null) {
      var maxX = 0, maxY = 0;
      nodes.concat(spec.zones).forEach(function (s) {
        if (s.x == null) return;
        maxX = Math.max(maxX, s.x + (s.w || 0)); maxY = Math.max(maxY, s.y + (s.h || 0));
      });
      (spec.notes || []).forEach(function (n) { maxX = Math.max(maxX, n.x + (n.w || 20)); maxY = Math.max(maxY, n.y + 4); });
      var pad = L ? num(L.margin, 3) : 3;
      if (spec.width == null) spec.width = Math.ceil(maxX + pad);
      if (spec.height == null) spec.height = Math.ceil(maxY + pad);
    }
  }

  function layoutGrid(nodes, cols, NW, NH, GX, GY, M) {
    var taken = {}, next = 0;
    nodes.forEach(function (n) { if (n.col != null && n.row != null) taken[n.row + ':' + n.col] = 1; });
    nodes.forEach(function (n) {
      if (n.x != null && n.y != null) return;
      var c = n.col, r = n.row;
      if (c == null || r == null) {
        while (taken[Math.floor(next / cols) + ':' + (next % cols)]) next++;
        r = Math.floor(next / cols); c = next % cols; next++;
      }
      taken[r + ':' + c] = 1;
      n.x = M + c * (NW + GX) + (NW - n.w) / 2;
      n.y = M + r * (NH + GY) + (NH - n.h) / 2;
    });
  }

  function layoutFlow(spec, nodes, dir, NW, NH, GX, GY, M, LG) {
    var byId = {}, out = {}, back = {};
    nodes.forEach(function (n) { byId[n.id] = n; out[n.id] = []; });
    (spec.edges || []).forEach(function (e, i) {
      if (byId[e.from] && byId[e.to] && e.from !== e.to && !e.back) out[e.from].push({ to: e.to, i: i });
    });
    /* DFS: an edge into a node still on the stack closes a cycle → ignored for ranking */
    var state = {}, post = [];
    function dfs(id) {
      state[id] = 1;
      out[id].forEach(function (o) {
        if (state[o.to] === 1) back[o.i] = 1;
        else if (!state[o.to]) dfs(o.to);
      });
      state[id] = 2; post.push(id);
    }
    nodes.forEach(function (n) { if (!state[n.id]) dfs(n.id); });
    var rank = {};
    nodes.forEach(function (n) { rank[n.id] = n.rank != null ? n.rank : 0; });
    post.slice().reverse().forEach(function (id) {
      out[id].forEach(function (o) {
        if (back[o.i] || byId[o.to].rank != null) return;
        rank[o.to] = Math.max(rank[o.to], rank[id] + 1);
      });
    });

    var lanes = (spec.lanes || []).slice();
    var laneIds = lanes.map(function (l) { return l.id; });
    var needDefault = nodes.some(function (n) { return laneIds.indexOf(n.lane) < 0; });
    if (needDefault) { lanes.push({ id: '', label: null }); laneIds.push(''); }
    var hasLanes = (spec.lanes || []).length > 0;
    var maxRank = 0, cells = {}, cap = {};
    nodes.forEach(function (n) {
      if (n.x != null && n.y != null) return;
      var lane = laneIds.indexOf(n.lane) >= 0 ? n.lane : '';
      n._lane = lane;
      maxRank = Math.max(maxRank, rank[n.id]);
      var key = lane + '|' + rank[n.id];
      (cells[key] = cells[key] || []).push(n);
      cap[lane] = Math.max(cap[lane] || 0, cells[key].length);
    });
    var PADX = hasLanes ? 2 : 0, PADT = hasLanes ? 3.5 : 0, PADB = hasLanes ? 2 : 0;
    var cursor = M + (hasLanes ? 1 : 0);
    var spanRanks = function (size, gap) { return (maxRank + 1) * size + maxRank * gap; };
    lanes.forEach(function (lane) {
      var k = cap[lane.id] || 0;
      if (!k) return;
      var bandStart = cursor, thick;
      for (var r = 0; r <= maxRank; r++) {
        var list = cells[lane.id + '|' + r] || [];
        list.forEach(function (n, idx) {
          if (dir === 'LR') {
            var off = (k - list.length) * (NH + GY) / 2;
            n.x = M + PADX + r * (NW + GX) + (NW - n.w) / 2;
            n.y = bandStart + PADT + off + idx * (NH + GY) + (NH - n.h) / 2;
          } else {
            var offx = (k - list.length) * (NW + GX) / 2;
            n.y = M + (hasLanes ? 1 : 0) + PADT + r * (NH + GY) + (NH - n.h) / 2;
            n.x = bandStart + PADX + offx + idx * (NW + GX) + (NW - n.w) / 2;
          }
        });
      }
      if (dir === 'LR') {
        thick = PADT + k * NH + (k - 1) * GY + PADB;
        if (lane.label) spec.zones.unshift({ id: lane.id, label: lane.label, tone: lane.tone, icon: lane.icon, note: lane.note,
          x: M, y: bandStart, w: PADX * 2 + spanRanks(NW, GX), h: thick, _lane: true });
      } else {
        thick = PADX * 2 + k * NW + (k - 1) * GX;
        if (lane.label) spec.zones.unshift({ id: lane.id, label: lane.label, tone: lane.tone, icon: lane.icon, note: lane.note,
          x: bandStart, y: M + 1, w: thick, h: PADT + spanRanks(NH, GY) + PADB, _lane: true });
      }
      cursor = bandStart + thick + (hasLanes ? LG : (dir === 'LR' ? GY : GX));
    });
  }

  function fitZones(spec) {
    var shapes = {};
    (spec.nodes || []).forEach(function (n) { shapes[n.id] = n; });
    spec.zones.forEach(function (z) { if (z.x != null) shapes[z.id] = z; });
    spec.zones.forEach(function (z) {
      if (z.x != null || !z.contains || !z.contains.length) return;
      var pad = num(z.pad, 2), x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      z.contains.forEach(function (id) {
        var s = shapes[id];
        if (!s || s.x == null) return;
        x0 = Math.min(x0, s.x); y0 = Math.min(y0, s.y); x1 = Math.max(x1, s.x + s.w); y1 = Math.max(y1, s.y + s.h);
      });
      if (x0 === Infinity) return;
      z.x = x0 - pad; z.y = y0 - pad - (z.label ? 1.5 : 0); z.w = x1 - x0 + 2 * pad; z.h = y1 - y0 + 2 * pad + (z.label ? 1.5 : 0);
      shapes[z.id] = z;
    });
  }

  /* ── Geometry: anchors and orthogonal routing ────────────────────────────────────── */
  function sidePoint(r, side, pos) {
    pos = pos == null ? 0.5 : pos;
    if (side === 'left') return [r.x, r.y + r.h * pos];
    if (side === 'right') return [r.x + r.w, r.y + r.h * pos];
    if (side === 'top') return [r.x + r.w * pos, r.y];
    return [r.x + r.w * pos, r.y + r.h];
  }
  function axisOf(side) { return side === 'left' || side === 'right' ? 'h' : 'v'; }
  function autoSides(a, b) {
    var gapX = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
    var gapY = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
    var acx = a.x + a.w / 2, bcx = b.x + b.w / 2, acy = a.y + a.h / 2, bcy = b.y + b.h / 2;
    if (gapX >= gapY) return bcx >= acx ? ['right', 'left'] : ['left', 'right'];
    return bcy >= acy ? ['bottom', 'top'] : ['top', 'bottom'];
  }
  var OPP = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' };

  function routeEdge(e, A, B, unit) {
    var sides = autoSides(A, B);
    var s0 = e.fromSide || sides[0], s1 = e.toSide || sides[1];
    var p0 = sidePoint(A, s0, e.fromPos), p1 = sidePoint(B, s1, e.toPos);
    var via = (e.via || []).map(function (v) { return [v[0] * unit, v[1] * unit]; });
    var M = 12; /* keep anchors this far from corners */

    if (via.length) {
      var f = via[0], l = via[via.length - 1];
      if (e.fromPos == null) {
        if (axisOf(s0) === 'v' && f[0] >= A.x + M && f[0] <= A.x + A.w - M) p0[0] = f[0];
        if (axisOf(s0) === 'h' && f[1] >= A.y + M && f[1] <= A.y + A.h - M) p0[1] = f[1];
      }
      if (e.toPos == null) {
        if (axisOf(s1) === 'v' && l[0] >= B.x + M && l[0] <= B.x + B.w - M) p1[0] = l[0];
        if (axisOf(s1) === 'h' && l[1] >= B.y + M && l[1] <= B.y + B.h - M) p1[1] = l[1];
      }
      var pts = [p0], cur = p0, curAxis = axisOf(s0);
      via.forEach(function (t) {
        if (Math.abs(cur[0] - t[0]) > .5 && Math.abs(cur[1] - t[1]) > .5) {
          var c = curAxis === 'h' ? [t[0], cur[1]] : [cur[0], t[1]];
          pts.push(c); curAxis = curAxis === 'h' ? 'v' : 'h';
        } else curAxis = Math.abs(cur[0] - t[0]) > .5 ? 'h' : 'v';
        pts.push(t); cur = t;
      });
      if (Math.abs(cur[0] - p1[0]) > .5 && Math.abs(cur[1] - p1[1]) > .5)
        pts.push(axisOf(s1) === 'h' ? [cur[0], p1[1]] : [p1[0], cur[1]]);
      pts.push(p1);
      return clean(pts);
    }

    var a0 = axisOf(s0), a1 = axisOf(s1), STUB = 22;
    /* straighten facing anchors when the shapes overlap on the cross axis */
    if (a0 === a1 && s1 === OPP[s0] && e.fromPos == null && e.toPos == null) {
      if (a0 === 'h') {
        var lo = Math.max(A.y, B.y) + M, hi = Math.min(A.y + A.h, B.y + B.h) - M;
        if (lo <= hi) {
          var ya = A.y + A.h / 2, yb = B.y + B.h / 2;
          var y = (ya >= lo && ya <= hi) ? ya : (yb >= lo && yb <= hi) ? yb : (lo + hi) / 2;
          p0[1] = p1[1] = y;
        }
      } else {
        var lo2 = Math.max(A.x, B.x) + M, hi2 = Math.min(A.x + A.w, B.x + B.w) - M;
        if (lo2 <= hi2) {
          var xa = A.x + A.w / 2, xb = B.x + B.w / 2;
          var x = (xa >= lo2 && xa <= hi2) ? xa : (xb >= lo2 && xb <= hi2) ? xb : (lo2 + hi2) / 2;
          p0[0] = p1[0] = x;
        }
      }
    }
    var mid = e.mid != null ? e.mid * unit : null;
    if (a0 === 'h' && a1 === 'h') {
      var d0 = s0 === 'right' ? 1 : -1, d1 = s1 === 'left' ? 1 : -1;
      if (Math.abs(p0[1] - p1[1]) < .5 && d0 === d1 && (p1[0] - p0[0]) * d0 > 0) return [p0, p1];
      if (d0 === d1 && (p1[0] - p0[0]) * d0 >= 2 * STUB) {
        var mx = mid != null ? mid : (p0[0] + p1[0]) / 2;
        return clean([p0, [mx, p0[1]], [mx, p1[1]], p1]);
      }
      if (d0 !== d1) { /* same-facing sides: loop around the outside */
        var ox = d0 > 0 ? Math.max(p0[0], p1[0]) + STUB : Math.min(p0[0], p1[0]) - STUB;
        if (mid != null) ox = mid;
        return clean([p0, [ox, p0[1]], [ox, p1[1]], p1]);
      }
      var my = mid != null ? mid : (p0[1] + p1[1]) / 2;
      return clean([p0, [p0[0] + d0 * STUB, p0[1]], [p0[0] + d0 * STUB, my], [p1[0] - d1 * STUB, my], [p1[0] - d1 * STUB, p1[1]], p1]);
    }
    if (a0 === 'v' && a1 === 'v') {
      var e0 = s0 === 'bottom' ? 1 : -1, e1 = s1 === 'top' ? 1 : -1;
      if (Math.abs(p0[0] - p1[0]) < .5 && e0 === e1 && (p1[1] - p0[1]) * e0 > 0) return [p0, p1];
      if (e0 === e1 && (p1[1] - p0[1]) * e0 >= 2 * STUB) {
        var my2 = mid != null ? mid : (p0[1] + p1[1]) / 2;
        return clean([p0, [p0[0], my2], [p1[0], my2], p1]);
      }
      if (e0 !== e1) {
        var oy = e0 > 0 ? Math.max(p0[1], p1[1]) + STUB : Math.min(p0[1], p1[1]) - STUB;
        if (mid != null) oy = mid;
        return clean([p0, [p0[0], oy], [p1[0], oy], p1]);
      }
      var mx2 = mid != null ? mid : (p0[0] + p1[0]) / 2;
      return clean([p0, [p0[0], p0[1] + e0 * STUB], [mx2, p0[1] + e0 * STUB], [mx2, p1[1] - e1 * STUB], [p1[0], p1[1] - e1 * STUB], p1]);
    }
    if (a0 === 'h') return clean([p0, [p1[0], p0[1]], p1]);
    return clean([p0, [p0[0], p1[1]], p1]);
  }
  function clean(pts) {
    var out = [];
    pts.forEach(function (p) {
      var q = out[out.length - 1];
      if (q && Math.abs(q[0] - p[0]) < .5 && Math.abs(q[1] - p[1]) < .5) return;
      out.push(p);
    });
    for (var i = out.length - 2; i > 0; i--) {
      var a = out[i - 1], b = out[i], c = out[i + 1];
      if ((Math.abs(a[0] - b[0]) < .5 && Math.abs(b[0] - c[0]) < .5) || (Math.abs(a[1] - b[1]) < .5 && Math.abs(b[1] - c[1]) < .5)) out.splice(i, 1);
    }
    return out;
  }
  function roundedPath(pts, radius) {
    var d = 'M' + r1(pts[0][0]) + ' ' + r1(pts[0][1]);
    for (var i = 1; i < pts.length - 1; i++) {
      var p = pts[i - 1], c = pts[i], n = pts[i + 1];
      var l1 = Math.hypot(c[0] - p[0], c[1] - p[1]), l2 = Math.hypot(n[0] - c[0], n[1] - c[1]);
      var rr = Math.min(radius, l1 / 2, l2 / 2);
      var a = [c[0] - (c[0] - p[0]) / l1 * rr, c[1] - (c[1] - p[1]) / l1 * rr];
      var b = [c[0] + (n[0] - c[0]) / l2 * rr, c[1] + (n[1] - c[1]) / l2 * rr];
      d += ' L' + r1(a[0]) + ' ' + r1(a[1]) + ' Q' + r1(c[0]) + ' ' + r1(c[1]) + ' ' + r1(b[0]) + ' ' + r1(b[1]);
    }
    var last = pts[pts.length - 1];
    return d + ' L' + r1(last[0]) + ' ' + r1(last[1]);
  }
  function trimEnd(pts, by) {
    var a = pts[pts.length - 2], b = pts[pts.length - 1];
    var L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L <= by + 1) return pts;
    var c = pts.slice();
    c[c.length - 1] = [b[0] - (b[0] - a[0]) / L * by, b[1] - (b[1] - a[1]) / L * by];
    return c;
  }
  function pointAlong(pts, frac) {
    var segs = [], total = 0;
    for (var i = 1; i < pts.length; i++) { var L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(L); total += L; }
    var target = total * frac;
    for (var j = 0; j < segs.length; j++) {
      if (target <= segs[j] || j === segs.length - 1) {
        var t = segs[j] ? Math.min(target / segs[j], 1) : 0;
        return [pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t];
      }
      target -= segs[j];
    }
    return pts[0];
  }
  function longestLegMid(pts) {
    var best = 0, at = [pts[0][0], pts[0][1]];
    for (var i = 1; i < pts.length; i++) {
      var L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (L > best + .5) { best = L; at = [(pts[i][0] + pts[i - 1][0]) / 2, (pts[i][1] + pts[i - 1][1]) / 2]; }
    }
    return at;
  }

  /* ── Renderer ────────────────────────────────────────────────────────────────────── */
  var counter = 0;

  function showError(fig, script, msg) {
    var p = document.createElement('p');
    p.className = 'dg-error';
    p.setAttribute('role', 'alert');
    p.textContent = msg;
    fig.insertBefore(p, script);
  }

  function render(script) {
    var fig = script.closest('figure.diagram');
    if (!fig) return;
    Array.prototype.slice.call(fig.children).forEach(function (c) { if (c !== script) fig.removeChild(c); });
    var spec;
    try { spec = JSON.parse(script.textContent); }
    catch (err) { showError(fig, script, 'Diagram spec is not valid JSON: ' + err.message); return; }
    if (!spec || typeof spec !== 'object') { showError(fig, script, 'Diagram spec must be a JSON object.'); return; }
    applyLayout(spec);

    var uid = 'dg' + (++counter);
    var U = spec.grid || 10;
    var W = (spec.width || 100) * U, H = (spec.height || 60) * U;
    var shapes = {};

    var frame = document.createElement('div');
    frame.className = 'dg-frame';
    frame.tabIndex = 0;
    frame.setAttribute('role', 'region');
    frame.setAttribute('aria-label', (spec.title || 'Diagram') + ' (diagram; scrolls sideways on small screens)');
    fig.insertBefore(frame, script);

    var svg = el('svg', { 'class': 'dg', viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-labelledby': uid + '-t ' + uid + '-d', preserveAspectRatio: 'xMidYMid meet' }, frame);
    svg.style.minWidth = Math.min(spec.minWidth || Math.round(W * 0.72), W) + 'px';
    svg.style.maxWidth = W + 'px'; /* never scale a small diagram up past its natural size */
    var titleEl = el('title', { id: uid + '-t' }, svg); titleEl.textContent = spec.title || 'Diagram';
    var descEl = el('desc', { id: uid + '-d' }, svg);

    var defs = el('defs', null, svg);
    var flt = el('filter', { id: uid + '-sh', x: '-20%', y: '-20%', width: '140%', height: '160%' }, defs);
    el('feDropShadow', { dx: 0, dy: 1, stdDeviation: 1, 'class': 'dg-sh1' }, flt);
    el('feDropShadow', { dx: 0, dy: 6, stdDeviation: 8, 'class': 'dg-sh2' }, flt);
    var pat = el('pattern', { id: uid + '-dots', width: 20, height: 20, patternUnits: 'userSpaceOnUse' }, defs);
    el('circle', { cx: 1.5, cy: 1.5, r: 1.1, 'class': 'dg-dot' }, pat);
    function marker(tone) {
      var id = uid + '-m-' + tone;
      if (!svg.querySelector('#' + id)) {
        var m = el('marker', { id: id, viewBox: '0 0 12 12', refX: 10.5, refY: 6, markerWidth: 11, markerHeight: 11, markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse', 'class': 'dg-tone-' + tone }, defs);
        el('path', { d: 'M1.5 1.8 L10.8 6 L1.5 10.2 Q3.6 6 1.5 1.8 Z', 'class': 'dg-arrowhead' }, m);
      }
      return 'url(#' + id + ')';
    }

    el('rect', { x: 0, y: 0, width: W, height: H, 'class': 'dg-canvas' }, svg);
    el('rect', { x: 0, y: 0, width: W, height: H, fill: 'url(#' + uid + '-dots)' }, svg);

    var gZones = el('g', { 'class': 'dg-zones' }, svg);
    var gEdges = el('g', { 'class': 'dg-edges' }, svg);
    var gNodes = el('g', { 'class': 'dg-nodes' }, svg);
    var gLabels = el('g', { 'class': 'dg-labels' }, svg);
    var gNotes = el('g', { 'class': 'dg-notes' }, svg);

    /* zones — parents first */
    var zones = (spec.zones || []).filter(function (z) { return z.x != null; })
      .sort(function (a, b) { return (a.parent ? 1 : 0) - (b.parent ? 1 : 0); });
    var zoneById = {};
    zones.forEach(function (z) { zoneById[z.id] = z; });
    zones.forEach(function (z) {
      var r = { x: z.x * U, y: z.y * U, w: z.w * U, h: z.h * U, title: z.label, kind: 'zone' };
      shapes[z.id] = r;
      var tone = toneOf(z.tone) || (z.parent && zoneById[z.parent] && toneOf(zoneById[z.parent].tone)) || 'slate';
      z._tone = tone;
      var inner = z.variant === 'inner' || !!z.parent;
      var g = el('g', { 'class': 'dg-zone dg-tone-' + tone + (inner ? ' dg-zone-inner' : '') }, gZones);
      el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: inner ? 14 : 18, 'class': 'dg-zone-box' }, g);
      if (z.label) {
        var hasIcon = !!z.icon, tw = textWidth(z.label, 12.5, 600);
        var tabW = 14 + (hasIcon ? 20 : 0) + tw + 14, tabH = 26, tx = r.x + 16, ty = r.y - tabH / 2;
        var tab = el('g', { 'class': 'dg-tab' }, g);
        el('rect', { x: r1(tx), y: r1(ty), width: r1(tabW), height: tabH, rx: tabH / 2, 'class': 'dg-tab-box' }, tab);
        if (hasIcon) icon(tab, z.icon, tx + 14 + 7, ty + tabH / 2, 15, 'dg-tab-icon');
        addText(tab, tx + 14 + (hasIcon ? 20 : 0), baseline(ty, tabH, 12.5), z.label, 'dg-tab-text');
      }
      if (z.note) addText(g, r.x + r.w - 16, r.y + 24, z.note, 'dg-zone-note', 'end');
    });

    function containingTone(r) {
      var best = null, area = Infinity, cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      zones.forEach(function (z) {
        var s = shapes[z.id];
        if (cx >= s.x && cx <= s.x + s.w && cy >= s.y && cy <= s.y + s.h && s.w * s.h < area) { best = z; area = s.w * s.h; }
      });
      return best ? best._tone : 'slate';
    }

    /* nodes */
    spec.nodes.forEach(function (n) {
      if (n.x == null || n.y == null) { console.warn('[diagram] node without a position (add x/y or a "layout")', n.id); return; }
      var r = { x: n.x * U, y: n.y * U, w: (n.w || 20) * U, h: (n.h || 8) * U, title: n.title, kind: 'node' };
      shapes[n.id] = r;
      var tone = toneOf(n.tone) || containingTone(r);
      var g = el('g', { 'class': 'dg-node dg-tone-' + tone + (n.dashed ? ' dg-node-dashed' : ''), 'data-id': n.id }, gNodes);
      var tip = el('title', null, g); tip.textContent = (n.title || n.id) + (n.subtitle ? ' — ' + n.subtitle : '');
      el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: 12, 'class': 'dg-card', filter: n.dashed ? null : 'url(#' + uid + '-sh)' }, g);

      var pad = 14, TS = 14, TLH = 18, SS = 12, SLH = 15.5;
      if ((n.layout || 'row') === 'stack') {
        var ir = 14, icx = r.x + pad + ir, icy = r.y + pad + ir;
        if (n.icon) { el('circle', { cx: icx, cy: icy, r: ir, 'class': 'dg-icon-bg' }, g); icon(g, n.icon, icx, icy, 17); }
        var tx0 = n.icon ? icx + ir + 10 : r.x + pad;
        var tl = wrap(n.title, TS, 600, r.x + r.w - pad - tx0, 1);
        addText(g, tx0, baseline(icy - TLH / 2, TLH, TS), tl[0] || '', 'dg-node-title');
        var maxSub = Math.max(1, Math.floor((r.y + r.h - pad - (icy + ir + 8)) / SLH));
        var sl = wrap(n.subtitle, SS, 400, r.w - 2 * pad, maxSub);
        sl.forEach(function (line, i) { addText(g, r.x + pad, baseline(icy + ir + 8 + i * SLH, SLH, SS), line, 'dg-node-sub'); });
      } else {
        var ir2 = r.h >= 70 ? 18 : 16, cy = r.y + r.h / 2;
        var icx2 = r.x + pad + ir2;
        if (n.icon) { el('circle', { cx: icx2, cy: cy, r: ir2, 'class': 'dg-icon-bg' }, g); icon(g, n.icon, icx2, cy, ir2 * 1.1); }
        var tx = n.icon ? icx2 + ir2 + 12 : r.x + pad;
        var tw2 = r.x + r.w - pad - tx;
        var avail = r.h - 2 * 10;
        var tLines = wrap(n.title, TS, 600, tw2, 2);
        var subMax = Math.max(0, Math.floor((avail - tLines.length * TLH - 2) / SLH));
        var sLines = wrap(n.subtitle, SS, 400, tw2, Math.min(subMax, 3));
        var blockH = tLines.length * TLH + (sLines.length ? 2 + sLines.length * SLH : 0);
        var top = cy - blockH / 2;
        tLines.forEach(function (line, i) { addText(g, tx, baseline(top + i * TLH, TLH, TS), line, 'dg-node-title'); });
        var st = top + tLines.length * TLH + 2;
        sLines.forEach(function (line, i) { addText(g, tx, baseline(st + i * SLH, SLH, SS), line, 'dg-node-sub'); });
      }
      if (n.badge) {
        var b = typeof n.badge === 'string' ? { text: n.badge } : n.badge;
        var btone = toneOf(b.tone) || tone, bw = textWidth(b.text, 10.5, 600) + 16, bh = 19;
        var bg = el('g', { 'class': 'dg-badge dg-tone-' + btone }, g);
        var bx = r.x + r.w - 12 - bw, by = r.y - bh / 2;
        el('rect', { x: r1(bx), y: r1(by), width: r1(bw), height: bh, rx: bh / 2, 'class': 'dg-badge-box' }, bg);
        addText(bg, bx + bw / 2, baseline(by, bh, 10.5), b.text, 'dg-badge-text', 'middle');
      }
    });

    /* edges */
    var descEdges = [];
    (spec.edges || []).forEach(function (e) {
      var A = shapes[e.from], B = shapes[e.to];
      if (!A || !B) { console.warn('[diagram] edge references an unknown id', e.from, '→', e.to); return; }
      var tone = e.tone || (e.step != null ? 'flow' : 'neutral');
      var pts = routeEdge(e, A, B, U);
      var arrow = e.arrow || 'end';
      var drawn = arrow === 'none' ? pts : trimEnd(pts, 1.5);
      if (arrow === 'both') drawn = trimEnd(drawn.slice().reverse(), 1.5).reverse();
      var g = el('g', { 'class': 'dg-edge dg-tone-' + tone + (e.style === 'dashed' ? ' dg-edge-dashed' : '') }, gEdges);
      el('path', {
        d: roundedPath(drawn, 12), 'class': 'dg-edge-line',
        'marker-end': arrow === 'none' ? null : marker(tone),
        'marker-start': arrow === 'both' ? marker(tone) : null
      }, g);

      var at = e.labelAt != null ? pointAlong(pts, e.labelAt) : longestLegMid(pts);
      if (e.label || e.step != null) {
        var lg = el('g', { 'class': 'dg-edge-label dg-tone-' + tone }, gLabels);
        var hasStep = e.step != null;
        if (e.label) {
          var lw = textWidth(e.label, 11.5, 600), ph = 22;
          var pw = lw + 20 + (hasStep ? 22 : 0);
          var px = at[0] - pw / 2, py = at[1] - ph / 2;
          el('rect', { x: r1(px), y: r1(py), width: r1(pw), height: ph, rx: ph / 2, 'class': 'dg-pill' }, lg);
          if (hasStep) {
            el('circle', { cx: r1(px + 12), cy: r1(at[1]), r: 9, 'class': 'dg-step-dot' }, lg);
            addText(lg, px + 12, baseline(py, ph, 10.5), String(e.step), 'dg-step-num', 'middle');
          }
          addText(lg, px + 10 + (hasStep ? 22 : 0), baseline(py, ph, 11.5), e.label, 'dg-pill-text');
        } else {
          el('circle', { cx: r1(at[0]), cy: r1(at[1]), r: 11.5, 'class': 'dg-step-ring' }, lg);
          el('circle', { cx: r1(at[0]), cy: r1(at[1]), r: 10, 'class': 'dg-step-dot' }, lg);
          addText(lg, at[0], baseline(at[1] - 10, 20, 11), String(e.step), 'dg-step-num', 'middle');
        }
      }
      descEdges.push((e.step != null ? 'Step ' + e.step + ': ' : '') + (A.title || e.from) + ' to ' + (B.title || e.to) + (e.label ? ' (' + e.label + ')' : '') + (e.style === 'dashed' ? ', dashed' : ''));
    });

    /* free notes */
    (spec.notes || []).forEach(function (n) {
      var x = n.x * U, y = n.y * U, w = (n.w || 20) * U;
      var lines = wrap(n.text, 12, 400, w, n.maxLines || 4);
      var anchor = n.align === 'middle' ? 'middle' : n.align === 'end' ? 'end' : null;
      var ax = anchor === 'middle' ? x + w / 2 : anchor === 'end' ? x + w : x;
      lines.forEach(function (line, i) { addText(gNotes, ax, baseline(y + i * 16, 16, 12), line, 'dg-note', anchor); });
    });

    /* accessible description */
    var parts = [];
    if (spec.summary) parts.push(spec.summary);
    zones.forEach(function (z) {
      var zr = shapes[z.id];
      var inside = spec.nodes.filter(function (n) {
        var s = shapes[n.id]; if (!s) return false;
        var cx = s.x + s.w / 2, cy = s.y + s.h / 2;
        return cx >= zr.x && cx <= zr.x + zr.w && cy >= zr.y && cy <= zr.y + zr.h;
      });
      parts.push('Group "' + (z.label || z.id) + '"' + (inside.length ? ' contains: ' + inside.map(function (n) { return n.title + (n.subtitle ? ' (' + n.subtitle + ')' : ''); }).join('; ') : '') + '.');
    });
    if (descEdges.length) parts.push('Connections: ' + descEdges.join('; ') + '.');
    descEl.textContent = parts.join(' ');

    /* legend */
    if (spec.legend && spec.legend.length) {
      var ul = document.createElement('ul');
      ul.className = 'dg-legend';
      ul.setAttribute('aria-label', 'Legend');
      spec.legend.forEach(function (it) {
        var li = document.createElement('li');
        var sw = document.createElementNS(NS, 'svg');
        sw.setAttribute('aria-hidden', 'true');
        sw.setAttribute('class', 'dg-swatch');
        if (it.kind === 'zone' || it.kind === 'node') {
          sw.setAttribute('viewBox', '0 0 22 14'); sw.setAttribute('width', 22); sw.setAttribute('height', 14);
          if (it.kind === 'zone') el('rect', { x: 1, y: 1, width: 20, height: 12, rx: 4, 'class': 'dg-zone-box' }, el('g', { 'class': 'dg-zone dg-tone-' + (toneOf(it.tone) || 'slate') }, sw));
          else el('rect', { x: 1, y: 1, width: 20, height: 12, rx: 4, 'class': 'dg-card' }, el('g', { 'class': 'dg-node' + (it.style === 'dashed' ? ' dg-node-dashed' : '') }, sw));
        } else {
          var t = it.tone || (it.step ? 'flow' : 'neutral');
          var w = it.step ? 54 : 34;
          sw.setAttribute('viewBox', '0 0 ' + w + ' 14'); sw.setAttribute('width', w); sw.setAttribute('height', 14);
          var gg = el('g', { 'class': 'dg-edge dg-tone-' + t + (it.style === 'dashed' ? ' dg-edge-dashed' : '') }, sw);
          el('path', { d: 'M1 7 H' + (w - 4), 'class': 'dg-edge-line' }, gg);
          el('path', { d: 'M' + (w - 9) + ' 3 L' + (w - 1) + ' 7 L' + (w - 9) + ' 11 Z', 'class': 'dg-arrowhead' }, el('g', { 'class': 'dg-tone-' + t }, sw));
          if (it.step) {
            var sg = el('g', { 'class': 'dg-edge-label dg-tone-' + t }, sw);
            el('circle', { cx: 20, cy: 7, r: 6.5, 'class': 'dg-step-dot' }, sg);
            addText(sg, 20, 10.3, '1', 'dg-step-num dg-step-num-sm', 'middle');
          }
        }
        li.appendChild(sw);
        li.appendChild(document.createTextNode(it.label));
        ul.appendChild(li);
      });
      fig.insertBefore(ul, script);
    }

    /* steps caption */
    if (spec.steps && spec.steps.length) {
      var cap = document.createElement('figcaption');
      cap.className = 'dg-caption';
      if (spec.stepsTitle) { var h = document.createElement('p'); h.className = 'dg-steps-title'; h.textContent = spec.stepsTitle; cap.appendChild(h); }
      var ol = document.createElement('ol');
      ol.className = 'dg-steps';
      spec.steps.forEach(function (s) {
        var li = document.createElement('li');
        if (typeof s === 'string') li.textContent = s;
        else {
          if (s.title) { var st = document.createElement('strong'); st.textContent = s.title; li.appendChild(st); li.appendChild(document.createTextNode(' ')); }
          li.appendChild(document.createTextNode(s.text || ''));
        }
        ol.appendChild(li);
      });
      cap.appendChild(ol);
      fig.insertBefore(cap, script);
    }
  }

  function renderAll() {
    counter = 0;
    Array.prototype.forEach.call(document.querySelectorAll('figure.diagram script.diagram-spec'), render);
  }

  window.HubDiagram = { render: renderAll, icons: function () { return Object.keys(ICONS); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', renderAll);
  else renderAll();
})();
