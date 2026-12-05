// Tests for the QA docs check (dev-kit testing pack). Run: make qa-docs-test
// Each test builds a small project in a temp dir, breaks one rule, and expects that rule's code.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CHECKER = path.join(path.dirname(fileURLToPath(import.meta.url)), 'testing-qa-docs-check.mjs');
const { runChecks, globToRegExp, gherkinScenarios, nextId, REQUIRED_SECTIONS } = await import(CHECKER);

const tmpDirs = [];
after(() => { for (const d of tmpDirs) fs.rmSync(d, { recursive: true, force: true }); });

function write(root, rel, content) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), content);
}

function doc({ sections = REQUIRED_SECTIONS, body = {} } = {}) {
  return ['# Orders', '', ...sections.flatMap((s) => [`## ${s}`, '', body[s] ?? '', ''])].join('\n');
}

const FEATURE = [
  '@orders',
  'Feature: Orders',
  '',
  '  @happy-path @ORDERS-BE-001',
  '  Scenario: List my orders',
  '    When I list orders',
  '    Then I see mine',
].join('\n');

const GOOD_BODY = {
  '2. Backend Scenarios': '| ID | Dimension |\n|---|---|\n| `ORDERS-BE-001` | Happy path |\n| `ORDERS-BE-002` | Auth |',
  '3. Frontend Scenarios': '| ID | Group |\n|---|---|\n| `ORDERS-FE-001` | Render |',
  '4. End-to-End Workflows': '### Workflow `ORDERS-E2E-001` — place an order',
  '5. Gherkin Scenarios': '```gherkin\n  @happy-path @ORDERS-BE-001\n  Scenario: List my orders\n```',
  '7. Traceability': '| `ORDERS-BE-001` | `@happy-path` | `tests/e2e/orders.spec.ts` |',
  '8. Gaps & Removed': '| 1 | `tests/e2e/refunds.spec.ts` to be written | E2E | Low | #12 |',
};

/** A passing project; `mutate(root, registry)` breaks it before the registry is written. */
function project(mutate = () => {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-docs-'));
  tmpDirs.push(root);
  const registry = {
    docRoot: 'docs/testing/modules',
    sources: {
      routes: ['src/routes/*.js'],
      pages: ['web/pages/**/*.jsx', '!**/*.test.jsx'],
      specs: ['tests/e2e/**/*.spec.ts'],
      features: ['docs/testing/features/*.feature'],
    },
    modules: [{
      id: 'orders', title: 'Orders', doc: 'docs/testing/modules/orders.md',
      owns: {
        routes: ['src/routes/orders.js'],
        pages: ['web/pages/orders/List.jsx'],
        specs: ['tests/e2e/orders.spec.ts'],
        features: ['docs/testing/features/orders.feature'],
      },
    }],
  };
  write(root, 'src/routes/orders.js', '');
  write(root, 'web/pages/orders/List.jsx', '');
  write(root, 'web/pages/orders/List.test.jsx', '');
  write(root, 'tests/e2e/orders.spec.ts', '');
  write(root, 'docs/testing/features/orders.feature', FEATURE);
  write(root, 'docs/testing/modules/orders.md', doc({ body: GOOD_BODY }));
  write(root, 'docs/testing/modules/_TEMPLATE.md', '# template');
  mutate(root, registry);
  write(root, 'docs/testing/qa-module-registry.json', JSON.stringify(registry, null, 2));
  return root;
}

const codes = (root) => runChecks({ root }).errors.map((e) => e.code);
const messages = (root) => runChecks({ root }).errors.map((e) => e.message).join('\n');

describe('passing projects', () => {
  test('a fully documented project passes', () => {
    assert.deepEqual(runChecks({ root: project() }).errors, []);
  });

  test('a fresh install (empty registry, no globs) passes', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-docs-'));
    tmpDirs.push(root);
    write(root, 'docs/testing/qa-module-registry.json',
      JSON.stringify({ sources: { routes: [], pages: [], specs: [], features: [] }, modules: [] }));
    write(root, 'docs/testing/modules/_TEMPLATE.md', '# template');
    assert.deepEqual(runChecks({ root }).errors, []);
  });

  test('the CLI exits 0 on success and 1 on failure', () => {
    assert.equal(spawnSync('node', [CHECKER, '--root', project()]).status, 0);
    const bad = spawnSync('node', [CHECKER, '--root', project((r) => fs.rmSync(path.join(r, 'docs/testing/modules/orders.md')))], { encoding: 'utf8' });
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /\[R2\]/);
  });
});

describe('R1 registry integrity', () => {
  test('invalid JSON', () => {
    const root = project();
    write(root, 'docs/testing/qa-module-registry.json', '{ nope');
    assert.deepEqual(codes(root), ['R1']);
  });
  test('duplicate ids', () => {
    const root = project((r, reg) => reg.modules.push({ id: 'orders', title: 'Again' }));
    assert.ok(codes(root).includes('R1'));
    assert.match(messages(root), /duplicate module id/);
  });
  test('non-kebab id and missing title', () => {
    const root = project((r, reg) => reg.modules.push({ id: 'Bad_Id' }, { id: 'no-title', doc: 'docs/testing/modules/orders.md' }));
    assert.match(messages(root), /kebab-case/);
    assert.match(messages(root), /"title" is required/);
  });
});

describe('R2 module docs', () => {
  test('missing doc', () => {
    assert.deepEqual(codes(project((r) => fs.rmSync(path.join(r, 'docs/testing/modules/orders.md')))), ['R2']);
  });
  test('orphan doc not in the registry', () => {
    const root = project((r) => write(r, 'docs/testing/modules/stray.md', '# stray'));
    assert.deepEqual(codes(root), ['R2']);
    assert.match(messages(root), /stray\.md is not listed/);
  });
});

describe('R3 mandatory sections', () => {
  test('a missing section', () => {
    const root = project((r) => write(r, 'docs/testing/modules/orders.md',
      doc({ sections: REQUIRED_SECTIONS.filter((s) => !s.startsWith('6.')), body: GOOD_BODY })));
    assert.deepEqual(codes(root), ['R3']);
    assert.match(messages(root), /6\. Test Steps/);
  });
  test('sections out of order', () => {
    const swapped = [...REQUIRED_SECTIONS];
    [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
    assert.deepEqual(codes(project((r) => write(r, 'docs/testing/modules/orders.md', doc({ sections: swapped, body: GOOD_BODY })))), ['R3']);
  });
});

describe('R4 ownership', () => {
  test('a route on disk owned by no module', () => {
    const root = project((r) => write(r, 'src/routes/refunds.js', ''));
    assert.deepEqual(codes(root), ['R4']);
    assert.match(messages(root), /src\/routes\/refunds\.js/);
  });
  test('a page nested deep owned by no module (and test files excluded)', () => {
    const root = project((r) => write(r, 'web/pages/admin/users/Edit.jsx', ''));
    assert.deepEqual(codes(root), ['R4']);
  });
  test('a file owned by two modules', () => {
    const root = project((r, reg) => {
      write(r, 'docs/testing/modules/admin.md', doc());
      reg.modules.push({ id: 'admin', title: 'Admin', doc: 'docs/testing/modules/admin.md', owns: { routes: ['src/routes/orders.js'] } });
    });
    assert.match(messages(root), /owned by more than one module/);
  });
  test('an owned path that was deleted', () => {
    const root = project((r) => fs.rmSync(path.join(r, 'src/routes/orders.js')));
    assert.deepEqual(codes(root), ['R4']);
    assert.match(messages(root), /does not exist/);
  });
});

describe('R5 spec traceability', () => {
  test('an owned spec not cited in §7', () => {
    const root = project((r) => write(r, 'docs/testing/modules/orders.md',
      doc({ body: { ...GOOD_BODY, '7. Traceability': '| `ORDERS-BE-001` | — |' } })));
    assert.deepEqual(codes(root), ['R5']);
  });
});

describe('R6 Gherkin mirrored into §5', () => {
  test('a scenario missing from §5', () => {
    const root = project((r) => write(r, 'docs/testing/features/orders.feature',
      `${FEATURE}\n\n  @validation\n  Scenario: Reject an empty order\n    When I submit nothing\n    Then I see an error`));
    assert.deepEqual(codes(root), ['R6']);
    assert.match(messages(root), /Reject an empty order/);
  });
  test('the same title with different tags', () => {
    const root = project((r) => write(r, 'docs/testing/features/orders.feature', FEATURE.replace('@happy-path', '@smoke')));
    assert.deepEqual(codes(root), ['R6']);
    assert.match(messages(root), /tags differ/);
  });
});

describe('R7 scenario IDs', () => {
  test('malformed ID', () => {
    const root = project((r) => write(r, 'docs/testing/modules/orders.md',
      doc({ body: { ...GOOD_BODY, '6. Test Steps': '### ORDERS-BE-12 — list' } })));
    assert.deepEqual(codes(root), ['R7']);
  });
  test('ID defined twice in non-adjacent rows', () => {
    const root = project((r) => write(r, 'docs/testing/modules/orders.md', doc({ body: {
      ...GOOD_BODY,
      '3. Frontend Scenarios': '| `ORDERS-FE-001` | Render |\n| `ORDERS-FE-002` | Empty |\n| `ORDERS-FE-001` | Delete |',
    } })));
    assert.deepEqual(codes(root), ['R7']);
    assert.match(messages(root), /ORDERS-FE-001 is defined 2 times/);
  });
  test('consecutive rows sharing one ID are one definition', () => {
    const root = project((r) => write(r, 'docs/testing/modules/orders.md', doc({ body: {
      ...GOOD_BODY, '3. Frontend Scenarios': '| `ORDERS-FE-001` | Render |\n| `ORDERS-FE-001` | (cont.) |',
    } })));
    assert.deepEqual(codes(root), []);
  });
  test('definition with another module prefix', () => {
    const root = project((r) => write(r, 'docs/testing/modules/orders.md', doc({ body: {
      ...GOOD_BODY, '2. Backend Scenarios': '| `BILLING-BE-001` | Happy path |',
    } })));
    assert.deepEqual(codes(root), ['R7']);
  });
});

describe('R8 citations of deleted files', () => {
  test('a doc citing a spec that does not exist', () => {
    const root = project((r) => write(r, 'docs/testing/modules/orders.md', doc({ body: {
      ...GOOD_BODY, '7. Traceability': `${GOOD_BODY['7. Traceability']}\n| \`ORDERS-FE-001\` | — | \`tests/e2e/gone.spec.ts\` |`,
    } })));
    assert.deepEqual(codes(root), ['R8']);
  });
  test('a proposed spec named in §8 is fine (covered by the passing fixture)', () => {
    assert.match(GOOD_BODY['8. Gaps & Removed'], /refunds\.spec\.ts/);
    assert.deepEqual(codes(project()), []);
  });
});

describe('helpers', () => {
  test('globToRegExp', () => {
    assert.ok(globToRegExp('src/**/*.ts').test('src/a/b/c.ts'));
    assert.ok(globToRegExp('src/**/*.ts').test('src/c.ts'));
    assert.ok(!globToRegExp('src/*.ts').test('src/a/c.ts'));
    assert.ok(globToRegExp('pages/*.{jsx,tsx}').test('pages/A.tsx'));
    assert.ok(!globToRegExp('a?.md').test('a/.md'));
  });
  test('gherkinScenarios reads tags and outlines', () => {
    assert.deepEqual(gherkinScenarios('@a @b\nScenario Outline: X  y\n  Given z'), [{ title: 'X y', tags: ['@a', '@b'] }]);
  });
  test('nextId scans the working tree and remote branches', () => {
    const root = project();
    const git = (...a) => execFileSync('git', ['-C', root, ...a], { stdio: 'ignore' });
    git('init', '-q', '-b', 'main');
    git('-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init');
    // Simulate an open PR branch (fetched as a remote-tracking ref) that already took ORDERS-BE-007.
    write(root, 'docs/testing/modules/orders.md', doc({ body: { ...GOOD_BODY, '2. Backend Scenarios': '| `ORDERS-BE-007` | x |' } }));
    git('add', '-A');
    git('-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '-q', '-m', 'pr');
    git('update-ref', 'refs/remotes/origin/feature/9-x', 'HEAD');
    write(root, 'docs/testing/modules/orders.md', doc({ body: GOOD_BODY }));
    assert.equal(nextId({ root, moduleId: 'orders', type: 'BE' }).id, 'ORDERS-BE-008');
    assert.equal(nextId({ root, moduleId: 'orders', type: 'FE' }).id, 'ORDERS-FE-002');
  });
});
