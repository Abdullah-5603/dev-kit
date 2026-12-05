#!/usr/bin/env node
/**
 * QA docs check — managed by dev-kit (testing pack). Run: make qa-docs-check
 *
 * Keeps the QA documentation layer honest: a route, page, spec or scenario cannot be added
 * without the module docs knowing about it. Source of truth: docs/testing/qa-module-registry.json.
 *
 *   R1  registry is valid JSON; module ids are unique kebab-case; every module has a title + doc
 *   R2  every module doc exists, and no doc in the doc folder is missing from the registry
 *   R3  every module doc has the 8 mandatory `## N. …` sections, verbatim and in order
 *   R4  every file matched by `sources.<kind>` globs is owned by exactly one module, and every
 *       owned path exists (kinds: routes, pages, specs, features; skipped when no globs)
 *   R5  every owned spec is cited in §7 Traceability of its module doc
 *   R6  every `Scenario:` in an owned .feature file appears in §5 of its module doc with the
 *       same title and the same tags
 *   R7  scenario IDs are well-formed (<MODULE>-BE|FE|E2E-nnn); a definition (§2/§3 table row,
 *       §4 workflow heading) uses the module's own prefix and is not defined twice
 *   R8  no module doc (outside §8) cites a spec or feature path that does not exist
 *
 * Also: --next-id <module> <BE|FE|E2E> prints the next free scenario ID, scanning the working
 * tree and every remote-tracking branch (the default branch and open PR branches — run
 * `git fetch` first), so two concurrent branches do not take the same number.
 *
 * Usage: node scripts/kit/testing-qa-docs-check.mjs [--root <dir>] [--registry <path>]
 * Node >= 18, standard library only.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const REQUIRED_SECTIONS = [
  '1. Surface Map',
  '2. Backend Scenarios',
  '3. Frontend Scenarios',
  '4. End-to-End Workflows',
  '5. Gherkin Scenarios',
  '6. Test Steps',
  '7. Traceability',
  '8. Gaps & Removed',
];
export const SOURCE_KINDS = ['routes', 'pages', 'specs', 'features'];
const DEFAULT_REGISTRY = 'docs/testing/qa-module-registry.json';
const DEFAULT_DOC_ROOT = 'docs/testing/modules';
const SKIP_DIRS = new Set(['.git', 'node_modules', '.kit', 'dist', 'build', 'coverage', '.next', 'vendor']);
// Anything that looks like a scenario ID; R7 then checks it is well-formed.
const ID_LIKE = /\b([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*)-(BE|FE|E2E)-(\d+)\b/g;

// ------------------------------------------------------------------ tiny glob
/** Glob → RegExp. Supports `**`, `*`, `?` and `{a,b}`; paths are posix, relative to root. */
export function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i];
    if (ch === '*') {
      if (glob[i + 1] === '*') {
        const slash = glob[i + 2] === '/';
        re += slash ? '(?:.*/)?' : '.*';
        i += slash ? 2 : 1;
      } else re += '[^/]*';
    } else if (ch === '?') re += '[^/]';
    else if (ch === '{') {
      const end = glob.indexOf('}', i);
      if (end === -1) { re += '\\{'; continue; }
      re += `(?:${glob.slice(i + 1, end).split(',').map((p) => p.replace(/[.+^$()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*')).join('|')})`;
      i = end;
    } else re += ch.replace(/[.+^$()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

/** The directory part of a glob before its first wildcard — where the walk starts. */
function globBase(glob) {
  const parts = glob.split('/');
  const base = [];
  for (const part of parts.slice(0, -1)) {
    if (/[*?{]/.test(part)) break;
    base.push(part);
  }
  return base.join('/');
}

function walk(root, dir, out) {
  const abs = path.join(root, dir);
  let entries;
  try { entries = fs.readdirSync(abs, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const rel = dir ? `${dir}/${e.name}` : e.name;
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(root, rel, out); }
    else if (e.isFile()) out.push(rel);
  }
  return out;
}

/** Files under root matching any of the globs (`!glob` entries exclude). */
export function expandGlobs(root, globs) {
  const include = globs.filter((g) => !g.startsWith('!'));
  const exclude = globs.filter((g) => g.startsWith('!')).map((g) => globToRegExp(g.slice(1)));
  const found = new Set();
  for (const glob of include) {
    const re = globToRegExp(glob);
    for (const file of walk(root, globBase(glob), [])) {
      if (re.test(file) && !exclude.some((x) => x.test(file))) found.add(file);
    }
  }
  return [...found].sort();
}

// ------------------------------------------------------------------ markdown helpers
function h2Headings(md) {
  return md.split('\n').filter((l) => l.startsWith('## ')).map((l) => l.slice(3).trim());
}

/** Body of a `## <heading>` section, up to the next `## `. */
export function section(md, heading) {
  const lines = md.split('\n');
  const start = lines.findIndex((l) => l.trim() === `## ${heading}`);
  if (start === -1) return '';
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) if (lines[i].startsWith('## ')) { end = i; break; }
  return lines.slice(start + 1, end).join('\n');
}

/** Scenario title → sorted scenario-level tags, from Gherkin text (a .feature or a §5 block). */
export function gherkinScenarios(text) {
  const scenarios = [];
  let pendingTags = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('@')) { pendingTags.push(...line.split(/\s+/).filter((t) => t.startsWith('@'))); continue; }
    const m = /^Scenario(?: Outline| Template)?:\s*(.+)$/.exec(line);
    if (m) {
      scenarios.push({ title: m[1].replace(/\s+/g, ' ').trim(), tags: [...new Set(pendingTags)].sort() });
      pendingTags = [];
    } else if (line && !line.startsWith('#')) pendingTags = [];
  }
  return scenarios;
}

const upper = (id) => id.toUpperCase();

// ------------------------------------------------------------------ the checks
export function runChecks({ root = process.cwd(), registryPath = DEFAULT_REGISTRY } = {}) {
  const errors = [];
  const fail = (code, message) => errors.push({ code, message });
  const stats = { modules: 0, docs: 0, scenarios: 0, files: 0 };
  const exists = (rel) => fs.existsSync(path.join(root, rel));

  // R1 — registry
  let registry;
  try {
    registry = JSON.parse(fs.readFileSync(path.join(root, registryPath), 'utf8'));
  } catch (e) {
    fail('R1', `${registryPath}: cannot read registry (${e.message})`);
    return { errors, stats };
  }
  const modules = Array.isArray(registry.modules) ? registry.modules : null;
  if (!modules) { fail('R1', `${registryPath}: "modules" must be an array`); return { errors, stats }; }
  const docRoot = registry.docRoot ?? DEFAULT_DOC_ROOT;
  const sources = registry.sources ?? {};
  stats.modules = modules.length;

  const seen = new Set();
  for (const [i, m] of modules.entries()) {
    const where = `modules[${i}]${m?.id ? ` (${m.id})` : ''}`;
    if (!m || typeof m.id !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(m.id)) {
      fail('R1', `${where}: "id" must be kebab-case (e.g. "billing", "user-settings")`);
      continue;
    }
    if (seen.has(m.id)) fail('R1', `${where}: duplicate module id "${m.id}"`);
    seen.add(m.id);
    if (typeof m.title !== 'string' || !m.title.trim()) fail('R1', `${where}: "title" is required`);
    if (m.doc !== undefined && typeof m.doc !== 'string') fail('R1', `${where}: "doc" must be a path string`);
    for (const kind of SOURCE_KINDS) {
      const list = m.owns?.[kind];
      if (list !== undefined && !Array.isArray(list)) fail('R1', `${where}: "owns.${kind}" must be an array of paths`);
    }
  }
  for (const kind of SOURCE_KINDS) {
    const list = sources[kind];
    if (list !== undefined && !Array.isArray(list)) fail('R1', `${registryPath}: "sources.${kind}" must be an array of globs`);
  }
  const valid = modules.filter((m) => m && typeof m.id === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(m.id));
  const docOf = (m) => (typeof m.doc === 'string' ? m.doc : `${docRoot}/${m.id}.md`);
  const owned = (m, kind) => (Array.isArray(m.owns?.[kind]) ? m.owns[kind] : []);

  // R2 — docs exist, no orphan docs
  const docs = new Map();
  for (const m of valid) {
    const doc = docOf(m);
    if (!exists(doc)) { fail('R2', `${m.id}: module doc ${doc} does not exist (copy ${docRoot}/_TEMPLATE.md)`); continue; }
    docs.set(m.id, fs.readFileSync(path.join(root, doc), 'utf8'));
  }
  stats.docs = docs.size;
  const claimedDocs = new Set(valid.map(docOf));
  if (exists(docRoot)) {
    for (const f of fs.readdirSync(path.join(root, docRoot))) {
      if (f.endsWith('.md') && !f.startsWith('_') && !claimedDocs.has(`${docRoot}/${f}`)) {
        fail('R2', `${docRoot}/${f} is not listed in the registry (add a module, or rename it _${f})`);
      }
    }
  }

  // R3 — mandatory sections, in order
  for (const [id, md] of docs) {
    const headings = h2Headings(md);
    const missing = REQUIRED_SECTIONS.filter((s) => !headings.includes(s));
    if (missing.length) fail('R3', `${id}: missing section(s) ${missing.map((s) => `"## ${s}"`).join(', ')}`);
    const positions = REQUIRED_SECTIONS.map((s) => headings.indexOf(s)).filter((p) => p !== -1);
    if (positions.some((p, i) => i > 0 && p < positions[i - 1])) fail('R3', `${id}: sections are out of order (expected ${REQUIRED_SECTIONS.map((s) => s.split('.')[0]).join(', ')})`);
  }

  // R4 — ownership of configured sources
  for (const kind of SOURCE_KINDS) {
    const owners = new Map();
    for (const m of valid) for (const f of owned(m, kind)) owners.set(f, [...(owners.get(f) ?? []), m.id]);
    for (const [f, ids] of owners) {
      if (!exists(f)) fail('R4', `${ids.join(', ')}: owns.${kind} lists ${f}, which does not exist`);
      if (ids.length > 1) fail('R4', `${f} is owned by more than one module (${ids.join(', ')})`);
    }
    const globs = Array.isArray(sources[kind]) ? sources[kind] : [];
    if (!globs.length) continue;
    const onDisk = expandGlobs(root, globs);
    stats.files += onDisk.length;
    for (const f of onDisk) {
      if (!owners.has(f)) fail('R4', `${f} (sources.${kind}) is not owned by any module — add it to a module's owns.${kind}`);
    }
  }

  // R5 — owned specs cited in §7
  for (const m of valid) {
    const md = docs.get(m.id);
    if (!md) continue;
    const traceability = section(md, '7. Traceability');
    for (const spec of owned(m, 'specs')) {
      if (exists(spec) && !traceability.includes(spec) && !traceability.includes(path.posix.basename(spec))) {
        fail('R5', `${m.id}: spec ${spec} is not cited in §7 Traceability`);
      }
    }
  }

  // R6 — Gherkin mirrored into §5
  for (const m of valid) {
    const md = docs.get(m.id);
    if (!md) continue;
    const mirrored = new Map(gherkinScenarios(section(md, '5. Gherkin Scenarios')).map((s) => [s.title, s.tags]));
    for (const feature of owned(m, 'features')) {
      if (!exists(feature)) continue;
      for (const s of gherkinScenarios(fs.readFileSync(path.join(root, feature), 'utf8'))) {
        stats.scenarios++;
        if (!mirrored.has(s.title)) {
          fail('R6', `${m.id}: "Scenario: ${s.title}" (${feature}) is missing from §5 Gherkin Scenarios`);
        } else if (mirrored.get(s.title).join(' ') !== s.tags.join(' ')) {
          fail('R6', `${m.id}: "Scenario: ${s.title}" tags differ — ${feature}: ${s.tags.join(' ') || '(none)'}; §5: ${mirrored.get(s.title).join(' ') || '(none)'}`);
        }
      }
    }
  }

  // R7 — scenario IDs
  for (const [id, md] of docs) {
    const prefix = upper(id);
    for (const match of md.matchAll(ID_LIKE)) {
      if (match[3].length < 3) fail('R7', `${id}: malformed scenario ID ${match[0]} — use three or more digits (${match[1]}-${match[2]}-${match[3].padStart(3, '0')})`);
    }
    const defs = definitionIds(md);
    for (const d of defs) {
      if (!d.startsWith(`${prefix}-`)) fail('R7', `${id}: scenario ${d} is defined here but does not use this module's prefix ${prefix}-`);
    }
    const blocks = defs.filter((d, i) => i === 0 || defs[i - 1] !== d);
    const counted = new Map();
    for (const d of blocks) counted.set(d, (counted.get(d) ?? 0) + 1);
    for (const [d, n] of counted) if (n > 1) fail('R7', `${id}: scenario ${d} is defined ${n} times — IDs are append-only; take the next free one (make qa-next-id)`);
  }

  // R8 — no citation of a deleted spec/feature
  const citeRes = ['specs', 'features'].flatMap((k) => (Array.isArray(sources[k]) ? sources[k] : []))
    .filter((g) => !g.startsWith('!')).map(globToRegExp);
  if (citeRes.length) {
    for (const [id, md] of docs) {
      const gaps = section(md, '8. Gaps & Removed');
      const body = gaps ? md.replace(gaps, '') : md;
      const tokens = new Set(body.split(/[\s`|()[\]<>"',]+/).map((t) => t.replace(/[.:;]+$/, '').replace(/^\.\//, '')));
      for (const t of tokens) {
        if (t && citeRes.some((re) => re.test(t)) && !exists(t)) fail('R8', `${id}: cites ${t}, which does not exist (outside §8)`);
      }
    }
  }

  return { errors, stats };
}

/** IDs defined by a doc: first-column IDs of §2/§3 table rows and §4 headings, in order. */
export function definitionIds(md) {
  const out = [];
  const rowId = /^\|\s*`?([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*-(?:BE|FE|E2E)-\d+)`?\s*\|/;
  for (const heading of ['2. Backend Scenarios', '3. Frontend Scenarios']) {
    for (const line of section(md, heading).split('\n')) {
      const m = rowId.exec(line.trim());
      if (m) out.push(m[1]);
    }
  }
  for (const line of section(md, '4. End-to-End Workflows').split('\n')) {
    if (!line.startsWith('### ')) continue;
    const m = /\b([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*-E2E-\d+)\b/.exec(line);
    if (m) out.push(m[1]);
  }
  return out;
}

// ------------------------------------------------------------------ next free ID
export function nextId({ root = process.cwd(), registryPath = DEFAULT_REGISTRY, moduleId, type }) {
  const registry = JSON.parse(fs.readFileSync(path.join(root, registryPath), 'utf8'));
  const mod = (registry.modules ?? []).find((m) => m.id === moduleId);
  if (!mod) throw new Error(`unknown module "${moduleId}"`);
  if (!['BE', 'FE', 'E2E'].includes(type)) throw new Error('type must be BE, FE or E2E');
  const doc = typeof mod.doc === 'string' ? mod.doc : `${registry.docRoot ?? DEFAULT_DOC_ROOT}/${moduleId}.md`;
  const texts = [];
  if (fs.existsSync(path.join(root, doc))) texts.push(fs.readFileSync(path.join(root, doc), 'utf8'));
  let refs = [];
  try {
    refs = execFileSync('git', ['-C', root, 'for-each-ref', '--format=%(refname)', 'refs/remotes'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split('\n').filter((r) => r && !r.endsWith('/HEAD'));
  } catch { /* not a git repo or no remotes: working tree only */ }
  for (const ref of refs) {
    try {
      texts.push(execFileSync('git', ['-C', root, 'show', `${ref}:${doc}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
    } catch { /* doc absent on that branch */ }
  }
  const re = new RegExp(`\\b${upper(moduleId).replace(/-/g, '\\-')}-${type}-(\\d+)\\b`, 'g');
  let max = 0;
  for (const t of texts) for (const m of t.matchAll(re)) max = Math.max(max, Number(m[1]));
  return { id: `${upper(moduleId)}-${type}-${String(max + 1).padStart(3, '0')}`, scanned: 1 + refs.length };
}

// ------------------------------------------------------------------ CLI
function arg(argv, name) {
  const i = argv.indexOf(name);
  return i === -1 ? undefined : argv[i + 1];
}

export function main(argv = process.argv.slice(2)) {
  const root = path.resolve(arg(argv, '--root') ?? process.cwd());
  const registryPath = arg(argv, '--registry') ?? DEFAULT_REGISTRY;
  const n = argv.indexOf('--next-id');
  if (n !== -1) {
    try {
      const { id, scanned } = nextId({ root, registryPath, moduleId: argv[n + 1], type: String(argv[n + 2] ?? '').toUpperCase() });
      console.log(id);
      console.error(`(scanned the working tree and ${scanned - 1} remote branch(es); run \`git fetch\` first for open PRs)`);
      return 0;
    } catch (e) {
      console.error(`❌ ${e.message}\nusage: --next-id <module-id> <BE|FE|E2E>`);
      return 1;
    }
  }
  const { errors, stats } = runChecks({ root, registryPath });
  if (errors.length) {
    console.error(`❌ QA docs check failed — ${errors.length} problem(s):\n`);
    for (const e of errors) console.error(`  [${e.code}] ${e.message}`);
    console.error('\nRules: docs/testing/QA_MASTER_PLAN.md · registry: docs/testing/qa-module-registry.json');
    return 1;
  }
  console.log(`✅ QA docs: ${stats.modules} module(s), ${stats.docs} doc(s), ${stats.files} source file(s), ${stats.scenarios} Gherkin scenario(s) mirrored`);
  return 0;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = main();
}
