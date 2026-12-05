#!/usr/bin/env node
/**
 * Hub check — managed by dev-kit (hub pack). Run: make hub-check   (status report: make hub-status)
 *
 * Keeps the project hub (docs/hub/) consistent, so a published copy never shows a broken page.
 *
 *   H1  index.html exists and holds every table marker pair (HUB:<TAB>:START … END) once, in order
 *   H2  every design page (designs/*.html except guide.html) has the four parts — IMPLEMENTED,
 *       ACCEPTED, PROPOSED, DECISIONS — each START/END once and in that order, plus HUB:RELATED
 *   H3  the Decision log is text only: no .mock, <img>, <svg>, <iframe> or <figure> inside it
 *   H4  every design entry is <article class="entry" id="e-<issue>-<slug>">, ids unique per page
 *   H5  every diagram and reference page has a HUB:VERIFIED stamp reading
 *       "Verified against <ref> @ <sha7> · <YYYY-MM-DD>" (or "Not verified yet" → warning);
 *       stamps older than 60 days → warning. Reference pages also need HUB:SOURCE; diagram pages
 *       need HUB:CURRENT, HUB:PLANNED and HUB:CHANGELOG
 *   H6  every page in a tab folder has exactly one row in its index.html table
 *       (<tr id="<folder>-<slug>"> linking <folder>/<slug>.html), and every row points at a file
 *   H7  every diagram spec (<script type="application/json" class="diagram-spec">) is a JSON object
 *       with a title, and its edges only reference node, zone or lane ids it defines
 *   H8  nothing loads from the network: no remote src=, stylesheet, @import or url() — the hub must
 *       open offline, from file://, and as a published copy
 *   H9  every relative link and src resolves to a file inside the hub
 *   H10 (warnings) design-row counts match the page; areas with proposals are listed in HUB:WAITING
 *
 * Usage: node scripts/kit/hub-check.mjs [--root <dir>] [--hub <dir>] [--today YYYY-MM-DD] [--status]
 *   --status  also prints open proposals, stale or missing stamps and per-area counts.
 * Exit 1 when any error is found. Node >= 18, standard library only.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const TABS = [
  { marker: 'PRODUCT', folder: 'product', kind: 'page' },
  { marker: 'DESIGNS', folder: 'designs', kind: 'design' },
  { marker: 'DIAGRAMS', folder: 'diagrams', kind: 'diagram' },
  { marker: 'WORKFLOWS', folder: 'workflows', kind: 'page' },
  { marker: 'QA', folder: 'qa', kind: 'page' },
  { marker: 'CICD', folder: 'cicd', kind: 'page' },
  { marker: 'SECURITY', folder: 'security', kind: 'page' },
  { marker: 'ENV', folder: 'env', kind: 'page' },
  { marker: 'INTEGRATIONS', folder: 'integrations', kind: 'page' },
];
export const INDEX_MARKERS = ['PRODUCT', 'DESIGNS', 'WAITING', 'DIAGRAMS', 'WORKFLOWS', 'QA', 'CICD', 'SECURITY', 'ENV', 'INTEGRATIONS'];
export const DESIGN_PARTS = ['IMPLEMENTED', 'ACCEPTED', 'PROPOSED', 'DECISIONS'];
export const STALE_DAYS = 60;
const GUIDE = 'designs/guide.html';
const SHARED_DIRS = new Set(['assets', 'templates']);
const STAMP_RE = /^Verified against (.+?) @ ([0-9a-f]{7,40}) · (\d{4}-\d{2}-\d{2})$/;
const ENTRY_ID_RE = /^e-\d+-[a-z0-9]+(?:-[a-z0-9]+)*$/;

// ------------------------------------------------------------------ small helpers
const stripComments = (html) => html.replace(/<!--[\s\S]*?-->/g, '');
const stripTags = (html) => html.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const posix = (p) => p.split(path.sep).join('/');

/** Positions of `<!-- HUB:NAME:START` / `<!-- HUB:NAME:END` comments (any trailing text allowed). */
export function markerPositions(html, name) {
  const find = (suffix) => {
    const re = new RegExp(`<!--\\s*HUB:${name}:${suffix}\\b`, 'g');
    return [...html.matchAll(re)].map((m) => m.index);
  };
  return { start: find('START'), end: find('END') };
}

/** Content between the START and END markers (comments inside kept), or null. */
export function markerBlock(html, name) {
  const { start, end } = markerPositions(html, name);
  if (start.length !== 1 || end.length !== 1 || end[0] < start[0]) return null;
  const from = html.indexOf('-->', start[0]);
  return from < 0 ? null : html.slice(from + 3, end[0]);
}

/** Text of an inline marker: <!-- HUB:NAME -->text<!-- /HUB:NAME --> */
export function inlineMarker(html, name) {
  const m = html.match(new RegExp(`<!--\\s*HUB:${name}\\s*-->([\\s\\S]*?)<!--\\s*/HUB:${name}\\s*-->`));
  return m ? m[1] : null;
}

export function parseStamp(text, today) {
  const t = stripTags(text ?? '');
  if (t === 'Not verified yet') return { state: 'unverified' };
  const m = t.match(STAMP_RE);
  if (!m) return { state: 'invalid', text: t };
  const date = new Date(`${m[3]}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== m[3]) return { state: 'invalid', text: t };
  const age = Math.floor((Date.parse(`${today}T00:00:00Z`) - date.getTime()) / 86400000);
  return { state: 'ok', ref: m[1], sha: m[2], date: m[3], age };
}

const ENTRY_RE = /<article\b([^>]*)>([\s\S]*?)<\/article>/g;
function entries(block) {
  const out = [];
  for (const m of stripComments(block ?? '').matchAll(ENTRY_RE)) {
    const cls = (m[1].match(/\bclass="([^"]*)"/) || [])[1] || '';
    if (!/(^|\s)entry(\s|$)/.test(cls)) continue;
    const id = (m[1].match(/\bid="([^"]*)"/) || [])[1] || '';
    const title = stripTags((m[2].match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/) || [])[1] || '');
    const meta = stripTags((m[2].match(/<div\b[^>]*class="[^"]*\bmeta\b[^"]*"[^>]*>([\s\S]*?)<\/div>/) || [])[1] || '');
    out.push({ id, title, meta });
  }
  return out;
}

const SPEC_RE = /<script\b([^>]*)>([\s\S]*?)<\/script>/g;
export function diagramSpecs(html) {
  const out = [];
  for (const m of stripComments(html).matchAll(SPEC_RE)) {
    if (/\bclass="[^"]*\bdiagram-spec\b[^"]*"/.test(m[1])) out.push(m[2]);
  }
  return out;
}

/** Returns a list of problems with one spec (empty = fine). */
export function checkSpec(text) {
  let spec;
  try { spec = JSON.parse(text); } catch (e) { return [`not valid JSON (${e.message})`]; }
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) return ['must be a JSON object'];
  const problems = [];
  if (typeof spec.title !== 'string' || !spec.title.trim()) problems.push('missing "title"');
  for (const k of ['nodes', 'zones', 'edges', 'lanes', 'notes', 'legend', 'steps']) {
    if (spec[k] !== undefined && !Array.isArray(spec[k])) problems.push(`"${k}" must be an array`);
  }
  if (problems.length) return problems;
  const ids = new Set();
  for (const k of ['nodes', 'zones', 'lanes']) {
    for (const item of spec[k] ?? []) {
      if (!item || typeof item.id !== 'string') { problems.push(`every item in "${k}" needs a string "id"`); continue; }
      if (ids.has(item.id)) problems.push(`duplicate id "${item.id}"`);
      ids.add(item.id);
    }
  }
  if (!spec.layout) {
    for (const n of spec.nodes ?? []) {
      if (n && typeof n.id === 'string' && (typeof n.x !== 'number' || typeof n.y !== 'number')) {
        problems.push(`node "${n.id}" has no x/y and the spec has no "layout"`);
      }
    }
  }
  for (const e of spec.edges ?? []) {
    for (const end of ['from', 'to']) {
      if (!ids.has(e?.[end])) problems.push(`edge ${e?.from} → ${e?.to}: unknown "${end}" id`);
    }
  }
  for (const z of spec.zones ?? []) {
    for (const id of z?.contains ?? []) if (!ids.has(id)) problems.push(`zone "${z.id}" contains unknown id "${id}"`);
  }
  return problems;
}

const REMOTE = /^(?:[a-z][a-z0-9+.-]*:)?\/\//i;
/** H8: anything that would make the page fetch from the network. */
export function remoteLoads(text, isCss) {
  const hits = [];
  const body = isCss ? text.replace(/\/\*[\s\S]*?\*\//g, '') : stripComments(text);
  if (!isCss) {
    for (const m of body.matchAll(/\ssrc(?:set)?\s*=\s*["']?\s*([^"'\s>]+)/gi)) if (REMOTE.test(m[1])) hits.push(`src=${m[1]}`);
    for (const m of body.matchAll(/<link\b[^>]*>/gi)) {
      const href = (m[0].match(/\bhref\s*=\s*["']?([^"'\s>]+)/i) || [])[1] || '';
      if (REMOTE.test(href)) hits.push(`<link href=${href}>`);
    }
  }
  for (const m of body.matchAll(/@import\s+(?:url\()?\s*["']?([^"')\s;]+)/gi)) if (REMOTE.test(m[1])) hits.push(`@import ${m[1]}`);
  for (const m of body.matchAll(/url\(\s*["']?([^"')\s]+)/gi)) {
    if (REMOTE.test(m[1]) && !hits.some((h) => h.endsWith(` ${m[1]}`))) hits.push(`url(${m[1]})`);
  }
  return hits;
}

/** H9: relative href/src values (not #, data:, mailto:, remote). */
export function relativeLinks(html) {
  const out = [];
  for (const m of stripComments(html).matchAll(/\s(?:href|src)\s*=\s*"([^"]*)"/gi)) {
    const v = m[1].trim();
    if (!v || v.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(v) || v.startsWith('//')) continue;
    out.push(v);
  }
  return out;
}

function listHtml(dir) {
  const out = [];
  const walk = (d) => {
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, ent.name);
      if (ent.isDirectory()) walk(p);
      else if (/\.(html|css)$/.test(ent.name)) out.push(p);
    }
  };
  if (fs.existsSync(dir)) walk(dir);
  return out;
}

function rowsOf(block) {
  const rows = [];
  for (const m of stripComments(block ?? '').matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/g)) {
    const id = (m[1].match(/\bid="([^"]*)"/) || [])[1];
    if (!id) continue; // placeholder / empty-state rows carry no id
    const href = (m[2].match(/\bhref="([^"]*)"/) || [])[1] || '';
    const cells = [...m[2].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map((c) => stripTags(c[1]));
    rows.push({ id, href, cells });
  }
  return rows;
}

// ------------------------------------------------------------------ the check
export function runChecks({ root = '.', hub = 'docs/hub', today = new Date().toISOString().slice(0, 10) } = {}) {
  const hubDir = path.resolve(root, hub);
  const errors = [];
  const warnings = [];
  const status = { designs: [], stale: [], unverified: [] };
  const err = (code, file, msg) => errors.push(`${code} ${file}: ${msg}`);
  const warn = (code, file, msg) => warnings.push(`${code} ${file}: ${msg}`);
  const read = (rel) => fs.readFileSync(path.join(hubDir, rel), 'utf8');

  if (!fs.existsSync(hubDir)) {
    err('H1', posix(path.relative(root, hubDir)) || hub, 'hub folder not found');
    return { errors, warnings, status };
  }
  const files = listHtml(hubDir).map((p) => posix(path.relative(hubDir, p)));
  const htmlFiles = files.filter((f) => f.endsWith('.html'));

  // H1 — index markers
  let index = null;
  if (!files.includes('index.html')) err('H1', 'index.html', 'missing');
  else {
    index = read('index.html');
    let last = -1;
    for (const name of INDEX_MARKERS) {
      const { start, end } = markerPositions(index, name);
      if (start.length !== 1 || end.length !== 1) { err('H1', 'index.html', `HUB:${name}:START/END must each appear exactly once (found ${start.length}/${end.length})`); continue; }
      if (end[0] < start[0]) { err('H1', 'index.html', `HUB:${name}:END comes before its START`); continue; }
      if (start[0] < last) err('H1', 'index.html', `HUB:${name} is out of order (expected ${INDEX_MARKERS.join(', ')})`);
      last = end[0];
    }
    if (inlineMarker(index, 'UPDATED') === null) warn('H1', 'index.html', 'no <!-- HUB:UPDATED -->date<!-- /HUB:UPDATED --> marker');
  }

  // Classify pages
  const pages = [];
  for (const f of htmlFiles) {
    if (f === 'index.html') continue;
    const top = f.includes('/') ? f.split('/')[0] : '';
    if (SHARED_DIRS.has(top)) continue;
    const tab = TABS.find((t) => t.folder === top);
    if (!tab || f.split('/').length !== 2) { warn('H6', f, 'not in a tab folder (product, designs, diagrams, workflows, qa, cicd, security, env, integrations) — it has no place in the index'); continue; }
    const kind = f === GUIDE ? 'page' : tab.kind;
    pages.push({ file: f, tab, kind, slug: path.basename(f, '.html') });
  }

  const designCounts = {};
  for (const { file, kind } of pages) {
    const html = read(file);
    if (kind === 'design') {
      // H2 — four parts in order
      let last = -1, ok = true;
      for (const part of DESIGN_PARTS) {
        const { start, end } = markerPositions(html, part);
        if (start.length !== 1 || end.length !== 1 || end[0] < start[0]) {
          err('H2', file, `HUB:${part}:START/END must each appear exactly once, START first (found ${start.length}/${end.length})`); ok = false; continue;
        }
        if (start[0] < last) { err('H2', file, `HUB:${part} is out of order (expected ${DESIGN_PARTS.join(' → ')})`); ok = false; }
        last = end[0];
      }
      if (inlineMarker(html, 'RELATED') === null) err('H2', file, 'missing <!-- HUB:RELATED -->…<!-- /HUB:RELATED -->');
      if (!ok) continue;
      // H3 — decision log is text only
      const log = stripComments(markerBlock(html, 'DECISIONS'));
      if (/\bclass="[^"]*\bmock\b/.test(log) || /<(img|svg|iframe|figure)\b/i.test(log)) {
        err('H3', file, 'the Decision log holds a mockup — it is text only (delete the losing option, keep one line)');
      }
      // H4 — entry ids
      const seen = new Set();
      const counts = {};
      for (const part of ['IMPLEMENTED', 'ACCEPTED', 'PROPOSED']) {
        const list = entries(markerBlock(html, part));
        counts[part] = list.length;
        for (const e of list) {
          if (!ENTRY_ID_RE.test(e.id)) err('H4', file, `entry "${e.title || '(untitled)'}" needs id="e-<issue>-<slug>" (got "${e.id}")`);
          else if (seen.has(e.id)) err('H4', file, `duplicate entry id "${e.id}"`);
          seen.add(e.id);
        }
        if (part === 'PROPOSED') counts.proposedEntries = list;
      }
      designCounts[file] = counts;
      status.designs.push({ file, implemented: counts.IMPLEMENTED, accepted: counts.ACCEPTED, proposed: counts.PROPOSED, proposals: counts.proposedEntries });
    } else {
      // H5 — stamps and page markers
      const stamp = inlineMarker(html, 'VERIFIED');
      if (stamp === null) err('H5', file, 'missing <!-- HUB:VERIFIED -->…<!-- /HUB:VERIFIED --> stamp');
      else {
        const s = parseStamp(stamp, today);
        if (s.state === 'invalid') err('H5', file, `stamp must read "Verified against <branch> @ <sha7> · <YYYY-MM-DD>" or "Not verified yet" (got "${s.text}")`);
        else if (s.state === 'unverified') { warn('H5', file, 'not verified yet — check it against its sources and stamp it'); status.unverified.push(file); }
        else if (s.age < 0) err('H5', file, `stamp date ${s.date} is in the future`);
        else if (s.age > STALE_DAYS) { warn('H5', file, `verified ${s.age} days ago (${s.date}) — re-check it against ${kind === 'diagram' ? 'the code' : 'its sources'}`); status.stale.push({ file, date: s.date, age: s.age }); }
      }
      if (kind === 'diagram') {
        for (const part of ['CURRENT', 'PLANNED', 'CHANGELOG']) if (markerBlock(html, part) === null) err('H5', file, `missing HUB:${part}:START/END`);
        const cur = markerBlock(html, 'CURRENT');
        if (cur !== null && diagramSpecs(cur).length === 0) warn('H5', file, 'Current has no diagram-kit figure');
      } else {
        if (inlineMarker(html, 'SOURCE') === null) err('H5', file, 'missing <!-- HUB:SOURCE -->…<!-- /HUB:SOURCE --> (the repo files this page describes)');
        if (markerBlock(html, 'CHANGELOG') === null) err('H5', file, 'missing HUB:CHANGELOG:START/END');
      }
    }
  }

  // H6 — index rows ↔ files
  if (index) {
    for (const tab of TABS) {
      const block = markerBlock(index, tab.marker);
      if (block === null) continue;
      const rows = rowsOf(block);
      const ids = new Set();
      const linked = new Set();
      for (const r of rows) {
        if (ids.has(r.id)) err('H6', 'index.html', `duplicate row id "${r.id}" in HUB:${tab.marker}`);
        ids.add(r.id);
        const expected = `${tab.folder}/${r.id.slice(tab.folder.length + 1)}.html`;
        if (!r.id.startsWith(`${tab.folder}-`)) { err('H6', 'index.html', `row "${r.id}" in HUB:${tab.marker} must be id="${tab.folder}-<slug>"`); continue; }
        if (r.href.split('#')[0] !== expected) err('H6', 'index.html', `row "${r.id}" must link ${expected} (links "${r.href}")`);
        if (!files.includes(expected)) err('H6', 'index.html', `row "${r.id}" points at ${expected}, which does not exist`);
        linked.add(expected);
        // H10 — counts
        const c = designCounts[expected];
        if (tab.kind === 'design' && c) {
          const got = r.cells.slice(1, 4).map((x) => Number.parseInt(x, 10));
          const want = [c.IMPLEMENTED, c.ACCEPTED, c.PROPOSED];
          if (got.some((v, i) => v !== want[i])) warn('H10', 'index.html', `row "${r.id}" counts ${got.join('/')} but the page has ${want.join('/')} (Implemented/Accepted/Proposed)`);
        }
      }
      for (const p of pages.filter((pg) => pg.tab === tab && pg.file !== GUIDE)) {
        if (!linked.has(p.file)) err('H6', 'index.html', `${p.file} has no row in HUB:${tab.marker} (add <tr id="${tab.folder}-${p.slug}">)`);
      }
    }
    // H10 — waiting list
    const waiting = stripComments(markerBlock(index, 'WAITING') ?? '');
    for (const d of status.designs) {
      const listed = waiting.includes(`href="${d.file}`);
      if (d.proposed > 0 && !listed) warn('H10', 'index.html', `${d.file} has ${d.proposed} proposal(s) but no HUB:WAITING line`);
      if (d.proposed === 0 && listed) warn('H10', 'index.html', `${d.file} is listed in HUB:WAITING but has nothing under Proposed`);
    }
  }

  // H7, H8, H9 — every hub file
  for (const f of files) {
    const text = read(f);
    for (const hit of remoteLoads(text, f.endsWith('.css'))) err('H8', f, `loads from the network: ${hit} — inline it or copy it into docs/hub/assets/`);
    if (!f.endsWith('.html')) continue;
    diagramSpecs(text).forEach((spec, i) => {
      for (const p of checkSpec(spec)) err('H7', f, `diagram spec #${i + 1}: ${p}`);
    });
    for (const link of relativeLinks(text)) {
      const target = decodeURI(link.split('#')[0].split('?')[0]);
      if (!target) continue;
      const abs = path.resolve(hubDir, path.dirname(f), target);
      const rel = posix(path.relative(hubDir, abs));
      if (rel.startsWith('..')) { err('H9', f, `link "${link}" leaves docs/hub/ — published copies only contain the hub; link the repo on GitHub instead`); continue; }
      if (!fs.existsSync(abs)) err('H9', f, `broken link "${link}"`);
    }
  }

  return { errors, warnings, status };
}

// ------------------------------------------------------------------ CLI
function main(argv) {
  const opts = { root: '.', hub: 'docs/hub' };
  let showStatus = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--root') opts.root = argv[++i];
    else if (a === '--hub') opts.hub = argv[++i];
    else if (a === '--today') opts.today = argv[++i];
    else if (a === '--status') showStatus = true;
    else if (a === '-h' || a === '--help') { console.log('usage: hub-check.mjs [--root <dir>] [--hub <dir>] [--today YYYY-MM-DD] [--status]'); return 0; }
    else { console.error(`unknown option ${a}`); return 2; }
  }
  const { errors, warnings, status } = runChecks(opts);

  if (showStatus) {
    console.log('Hub status');
    console.log('');
    if (!status.designs.length) console.log('  Design pages: none yet');
    for (const d of status.designs) {
      console.log(`  ${d.file}: ${d.implemented} implemented · ${d.accepted} accepted · ${d.proposed} proposed`);
    }
    const open = status.designs.filter((d) => d.proposed > 0);
    console.log('');
    console.log(open.length ? 'Open proposals (waiting for the owner — /hub decide):' : 'Open proposals: none');
    for (const d of open) for (const e of d.proposals) console.log(`  ${d.file}#${e.id}  ${e.title}${e.meta ? `  [${e.meta}]` : ''}`);
    console.log('');
    console.log(status.stale.length ? `Stale stamps (> ${STALE_DAYS} days — re-check):` : `Stale stamps (> ${STALE_DAYS} days): none`);
    for (const s of status.stale) console.log(`  ${s.file}  ${s.date} (${s.age} days)`);
    if (status.unverified.length) {
      console.log('');
      console.log('Never verified:');
      for (const f of status.unverified) console.log(`  ${f}`);
    }
    console.log('');
  }

  for (const w of warnings) console.log(`⚠️  ${w}`);
  for (const e of errors) console.log(`❌ ${e}`);
  if (errors.length) {
    console.log(`\n❌ hub check failed: ${errors.length} error(s), ${warnings.length} warning(s). Rules: .claude/commands/hub.md`);
    return 1;
  }
  console.log(`✅ hub check passed${warnings.length ? ` (${warnings.length} warning(s))` : ''}`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = main(process.argv.slice(2));
