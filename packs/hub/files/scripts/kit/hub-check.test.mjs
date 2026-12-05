// Tests for the hub check (dev-kit hub pack). Run: make hub-test
// Each test builds a small hub in a temp dir, breaks one rule, and expects that rule's code.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CHECKER = path.join(path.dirname(fileURLToPath(import.meta.url)), 'hub-check.mjs');
const { runChecks, parseStamp, checkSpec, remoteLoads, relativeLinks, markerBlock, INDEX_MARKERS } = await import(CHECKER);

const TODAY = '2026-03-01';
const tmpDirs = [];
after(() => { for (const d of tmpDirs) fs.rmSync(d, { recursive: true, force: true }); });

function write(root, rel, content) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), content);
}

const ROWS = {
  PRODUCT: '<tr id="product-overview"><td><a href="product/overview.html">Overview</a></td><td>x</td><td>y</td></tr>',
  DESIGNS: '<tr id="designs-auth"><td><a href="designs/auth.html">Auth</a></td><td class="num">1</td><td class="num">0</td><td class="num">1</td><td>2026-02-01</td></tr>',
  WAITING: '<li><a href="designs/auth.html#proposed">Auth</a> · 1 option</li>',
  DIAGRAMS: '<tr id="diagrams-arch"><td><a href="diagrams/arch.html">Architecture</a></td><td>Platform</td><td>2026-02-01</td><td>—</td></tr>',
};

function indexHtml(rows = ROWS, order = INDEX_MARKERS) {
  const blocks = order.map((m) => `<!-- HUB:${m}:START — rows -->\n${rows[m] ?? '<tr class="empty-row"><td>none</td></tr>'}\n<!-- HUB:${m}:END -->`);
  return `<!DOCTYPE html><html><head><link rel="stylesheet" href="assets/hub.css"></head><body>
<p>Updated <!-- HUB:UPDATED -->2026-02-01<!-- /HUB:UPDATED --></p>
<table>${blocks.join('\n')}</table><script src="assets/hub.js"></script></body></html>`;
}

const entry = (id, pill = 'proposed', mock = true) =>
  `<article class="entry" id="${id}"><h3>Option A · Thing</h3><div class="meta"><span class="pill ${pill}">${pill}</span><span>#12</span></div>${mock ? '<div class="mock"><p>mock</p></div>' : ''}</article>`;

function designHtml({ implemented = entry('e-10-login', 'implemented'), accepted = '', proposed = entry('e-12-signup'), decisions = '<li>2026-02-01 · picked A</li>', order = ['IMPLEMENTED', 'ACCEPTED', 'PROPOSED', 'DECISIONS'], related = true } = {}) {
  const body = { IMPLEMENTED: implemented, ACCEPTED: accepted, PROPOSED: proposed, DECISIONS: decisions };
  return `<!DOCTYPE html><html><body><a href="../index.html#designs">back</a>
${related ? '<p>Related: <!-- HUB:RELATED -->none<!-- /HUB:RELATED --></p>' : ''}
${order.map((p) => `<!-- HUB:${p}:START -->\n${body[p]}\n<!-- HUB:${p}:END -->`).join('\n')}
</body></html>`;
}

const SPEC = JSON.stringify({ title: 'Arch', layout: 'flow', nodes: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }], edges: [{ from: 'a', to: 'b' }] });
function diagramHtml({ stamp = 'Verified against main @ abc1234 · 2026-02-01', spec = SPEC } = {}) {
  return `<!DOCTYPE html><html><body><p><!-- HUB:VERIFIED -->${stamp}<!-- /HUB:VERIFIED --></p>
<!-- HUB:CURRENT:START --><figure class="diagram"><script type="application/json" class="diagram-spec">${spec}</script></figure><!-- HUB:CURRENT:END -->
<!-- HUB:PLANNED:START --><!-- HUB:PLANNED:END --><!-- HUB:CHANGELOG:START --><!-- HUB:CHANGELOG:END -->
<script src="../assets/diagram.js"></script></body></html>`;
}
function pageHtml({ stamp = 'Verified against main @ abc1234 · 2026-02-01', source = true } = {}) {
  return `<!DOCTYPE html><html><body><p><!-- HUB:VERIFIED -->${stamp}<!-- /HUB:VERIFIED --></p>
${source ? '<p><!-- HUB:SOURCE --><code>README.md</code><!-- /HUB:SOURCE --></p>' : ''}
<!-- HUB:CHANGELOG:START --><!-- HUB:CHANGELOG:END --></body></html>`;
}

function makeHub(overrides = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-check-'));
  tmpDirs.push(root);
  const files = {
    'docs/hub/index.html': indexHtml(),
    'docs/hub/assets/hub.css': 'body { color: black; }',
    'docs/hub/assets/hub.js': '',
    'docs/hub/assets/diagram.js': '',
    'docs/hub/designs/guide.html': pageHtml(),
    'docs/hub/designs/auth.html': designHtml(),
    'docs/hub/diagrams/arch.html': diagramHtml(),
    'docs/hub/product/overview.html': pageHtml(),
    ...overrides,
  };
  for (const [rel, content] of Object.entries(files)) if (content !== null) write(root, rel, content);
  return root;
}

const codes = (list) => list.map((l) => l.split(' ')[0]);
const check = (root) => runChecks({ root, today: TODAY });

describe('a consistent hub', () => {
  test('passes with no errors and no warnings', () => {
    const r = check(makeHub());
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.warnings, []);
    assert.equal(r.status.designs[0].proposed, 1);
  });
  test('CLI exits 0, and 1 on an error; --status lists open proposals', () => {
    const good = makeHub();
    const ok = spawnSync(process.execPath, [CHECKER, '--root', good, '--today', TODAY, '--status'], { encoding: 'utf8' });
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    assert.match(ok.stdout, /designs\/auth\.html#e-12-signup/);
    const bad = makeHub({ 'docs/hub/diagrams/arch.html': diagramHtml({ stamp: 'yesterday' }) });
    const ko = spawnSync(process.execPath, [CHECKER, '--root', bad, '--today', TODAY], { encoding: 'utf8' });
    assert.equal(ko.status, 1);
    assert.match(ko.stdout, /H5/);
  });
});

describe('H1 index markers', () => {
  test('missing index', () => assert.ok(codes(check(makeHub({ 'docs/hub/index.html': null })).errors).includes('H1')));
  test('missing marker', () => {
    const r = check(makeHub({ 'docs/hub/index.html': indexHtml(ROWS, INDEX_MARKERS.filter((m) => m !== 'QA')) }));
    assert.ok(r.errors.some((e) => e.startsWith('H1') && e.includes('HUB:QA')));
  });
  test('markers out of order', () => {
    const order = [...INDEX_MARKERS]; [order[0], order[3]] = [order[3], order[0]];
    assert.ok(check(makeHub({ 'docs/hub/index.html': indexHtml(ROWS, order) })).errors.some((e) => e.startsWith('H1') && e.includes('out of order')));
  });
});

describe('H2–H4 design pages', () => {
  test('a missing part', () => {
    const r = check(makeHub({ 'docs/hub/designs/auth.html': designHtml({ order: ['IMPLEMENTED', 'ACCEPTED', 'DECISIONS'] }) }));
    assert.ok(r.errors.some((e) => e.startsWith('H2') && e.includes('PROPOSED')));
  });
  test('parts out of order', () => {
    const r = check(makeHub({ 'docs/hub/designs/auth.html': designHtml({ order: ['ACCEPTED', 'IMPLEMENTED', 'PROPOSED', 'DECISIONS'] }) }));
    assert.ok(r.errors.some((e) => e.startsWith('H2') && e.includes('out of order')));
  });
  test('missing HUB:RELATED', () => {
    assert.ok(codes(check(makeHub({ 'docs/hub/designs/auth.html': designHtml({ related: false }) })).errors).includes('H2'));
  });
  test('a mockup in the Decision log', () => {
    const r = check(makeHub({ 'docs/hub/designs/auth.html': designHtml({ decisions: '<li>picked A</li>' + entry('e-9-old') }) }));
    assert.ok(codes(r.errors).includes('H3'));
    const r2 = check(makeHub({ 'docs/hub/designs/auth.html': designHtml({ decisions: '<li><img src="x.png" alt=""></li>' }) }));
    assert.ok(codes(r2.errors).includes('H3'));
  });
  test('a mockup only mentioned in a comment is fine', () => {
    const r = check(makeHub({ 'docs/hub/designs/auth.html': designHtml({ decisions: '<!-- <div class="mock"> example --><li>ok</li>' }) }));
    assert.ok(!codes(r.errors).includes('H3'));
  });
  test('bad and duplicate entry ids', () => {
    const r = check(makeHub({ 'docs/hub/designs/auth.html': designHtml({ proposed: entry('option-a') }) }));
    assert.ok(codes(r.errors).includes('H4'));
    const r2 = check(makeHub({ 'docs/hub/designs/auth.html': designHtml({ accepted: entry('e-10-login', 'accepted') }) }));
    assert.ok(r2.errors.some((e) => e.startsWith('H4') && e.includes('duplicate')));
  });
});

describe('H5 stamps', () => {
  test('parseStamp', () => {
    assert.equal(parseStamp('Verified against main @ abc1234 · 2026-02-01', TODAY).state, 'ok');
    assert.equal(parseStamp('Verified against <code>CLAUDE.md</code> @ abcdef0123 · 2026-02-01', TODAY).ref, 'CLAUDE.md');
    assert.equal(parseStamp('Not verified yet', TODAY).state, 'unverified');
    assert.equal(parseStamp('Verified against main @ ABC · 2026-02-01', TODAY).state, 'invalid');
    assert.equal(parseStamp('Verified against main @ abc1234 · 2026-02-30', TODAY).state, 'invalid');
    assert.equal(parseStamp('Verified against main @ abc1234 · 2025-12-01', TODAY).age, 90);
  });
  test('malformed stamp is an error; missing stamp too', () => {
    assert.ok(codes(check(makeHub({ 'docs/hub/diagrams/arch.html': diagramHtml({ stamp: 'checked last week' }) })).errors).includes('H5'));
    assert.ok(codes(check(makeHub({ 'docs/hub/product/overview.html': '<html><!-- HUB:SOURCE -->x<!-- /HUB:SOURCE --><!-- HUB:CHANGELOG:START --><!-- HUB:CHANGELOG:END --></html>' })).errors).includes('H5'));
  });
  test('stale and unverified stamps are warnings', () => {
    const r = check(makeHub({
      'docs/hub/diagrams/arch.html': diagramHtml({ stamp: 'Verified against main @ abc1234 · 2025-10-01' }),
      'docs/hub/product/overview.html': pageHtml({ stamp: 'Not verified yet' }),
    }));
    assert.deepEqual(r.errors, []);
    assert.equal(r.status.stale.length, 1);
    assert.deepEqual(r.status.unverified, ['product/overview.html']);
    assert.equal(codes(r.warnings).filter((c) => c === 'H5').length, 2);
  });
  test('a future date is an error', () => {
    assert.ok(codes(check(makeHub({ 'docs/hub/diagrams/arch.html': diagramHtml({ stamp: 'Verified against main @ abc1234 · 2027-01-01' }) })).errors).includes('H5'));
  });
  test('reference pages need HUB:SOURCE', () => {
    const r = check(makeHub({ 'docs/hub/product/overview.html': pageHtml({ source: false }) }));
    assert.ok(r.errors.some((e) => e.startsWith('H5') && e.includes('SOURCE')));
  });
});

describe('H6 index rows', () => {
  test('a page without a row', () => {
    const r = check(makeHub({ 'docs/hub/diagrams/flow.html': diagramHtml() }));
    assert.ok(r.errors.some((e) => e.startsWith('H6') && e.includes('diagrams/flow.html')));
  });
  test('a row without a page', () => {
    const r = check(makeHub({ 'docs/hub/diagrams/arch.html': null }));
    assert.ok(r.errors.some((e) => e.startsWith('H6') && e.includes('does not exist')));
  });
  test('a row with the wrong id or link', () => {
    const rows = { ...ROWS, DIAGRAMS: '<tr id="d-arch"><td><a href="diagrams/arch.html">A</a></td></tr>' };
    assert.ok(codes(check(makeHub({ 'docs/hub/index.html': indexHtml(rows) })).errors).includes('H6'));
  });
  test('the design guide needs no row', () => {
    assert.ok(!check(makeHub()).errors.some((e) => e.includes('guide.html')));
  });
});

describe('H7 diagram specs', () => {
  test('checkSpec', () => {
    assert.deepEqual(checkSpec(SPEC), []);
    assert.match(checkSpec('{ nope')[0], /not valid JSON/);
    assert.ok(checkSpec('{"nodes":[]}').some((p) => p.includes('title')));
    assert.ok(checkSpec('{"title":"x","layout":"flow","nodes":[{"id":"a"}],"edges":[{"from":"a","to":"z"}]}').some((p) => p.includes('unknown')));
    assert.ok(checkSpec('{"title":"x","nodes":[{"id":"a"}]}').some((p) => p.includes('no x/y')));
    assert.deepEqual(checkSpec('{"title":"x","lanes":[{"id":"l"}],"layout":"flow","nodes":[{"id":"a","lane":"l"}],"zones":[{"id":"z","contains":["a"]}],"edges":[{"from":"z","to":"l"}]}'), []);
  });
  test('an invalid spec in a page fails', () => {
    assert.ok(codes(check(makeHub({ 'docs/hub/diagrams/arch.html': diagramHtml({ spec: '{"title": "x",}' }) })).errors).includes('H7'));
  });
});

describe('H8 remote loads', () => {
  test('remoteLoads', () => {
    assert.equal(remoteLoads('<img src="https://example.com/a.png">', false).length, 1);
    assert.equal(remoteLoads('<script src="//cdn.example.com/x.js"></script>', false).length, 1);
    assert.equal(remoteLoads('<link rel="stylesheet" href="https://example.com/f.css">', false).length, 1);
    assert.equal(remoteLoads('@import url("https://example.com/f.css");', true).length, 1);
    assert.equal(remoteLoads('<a href="https://example.com">fine</a><img src="data:image/png;base64,AA">', false).length, 0);
    assert.equal(remoteLoads('<!-- <img src="https://example.com/a.png"> -->', false).length, 0);
  });
  test('a remote image in a page fails', () => {
    const r = check(makeHub({ 'docs/hub/designs/auth.html': designHtml({ proposed: entry('e-12-signup').replace('<p>mock</p>', '<img src="https://example.com/x.png" alt="x">') }) }));
    assert.ok(codes(r.errors).includes('H8'));
  });
  test('a remote font in CSS fails', () => {
    assert.ok(codes(check(makeHub({ 'docs/hub/assets/hub.css': 'body{background:url(https://example.com/bg.png)}' })).errors).includes('H8'));
  });
});

describe('H9 relative links', () => {
  test('relativeLinks skips anchors, data and absolute URLs', () => {
    assert.deepEqual(relativeLinks('<a href="#x">a</a><a href="https://x.y">b</a><a href="a.html#y">c</a><img src="data:x">'), ['a.html#y']);
  });
  test('a broken link fails; a link out of the hub fails', () => {
    assert.ok(codes(check(makeHub({ 'docs/hub/product/overview.html': pageHtml() + '<a href="missing.html">x</a>' })).errors).includes('H9'));
    assert.ok(check(makeHub({ 'docs/hub/product/overview.html': pageHtml() + '<a href="../../README.md">x</a>' })).errors.some((e) => e.includes('leaves docs/hub')));
  });
});

describe('H10 consistency warnings', () => {
  test('wrong counts and a missing waiting line', () => {
    const rows = { ...ROWS, WAITING: '', DESIGNS: ROWS.DESIGNS.replace('<td class="num">1</td><td>2026', '<td class="num">0</td><td>2026') };
    const r = check(makeHub({ 'docs/hub/index.html': indexHtml(rows) }));
    assert.deepEqual(r.errors, []);
    assert.equal(codes(r.warnings).filter((c) => c === 'H10').length, 2);
  });
});

test('markerBlock returns the content between markers', () => {
  assert.equal(markerBlock('a<!-- HUB:X:START note -->mid<!-- HUB:X:END -->b', 'X'), 'mid');
  assert.equal(markerBlock('<!-- HUB:X:END --><!-- HUB:X:START -->', 'X'), null);
});
