// Tests for the secret scanner (dev-kit guards pack). Run: make guards-test
// Pins the deny / ask / allow decisions of .claude/hooks/secret-scanner.mjs, that a reason
// never repeats the secret, both output contracts, warn mode and the Copilot wrapper.
//
// Every secret-shaped fixture is assembled at run time from fragments so this file never
// contains a full token literal (and cannot trip a repository secret scanner).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const HOOK = path.join(root, '.claude', 'hooks', 'secret-scanner.mjs');
const WRAPPER = path.join(root, '.github', 'hooks', 'guards', 'run.sh');
const { scanText, analyzeWrite, isExemptPath } = await import(HOOK);

// ---- fake credentials, built from fragments
const FAKE = {
  aws: 'AKIA' + 'Q7RT' + 'ZP92' + 'LM4X' + 'VB8N',
  github: 'ghp_' + 'x'.repeat(36),
  githubPat: 'github_pat_' + '1A2b3C4d'.repeat(4),
  slack: 'xox' + 'b-' + '0000000000-' + 'aBcDeFgHiJ',
  stripe: 'sk_' + 'live_' + 'Q'.repeat(10) + '9'.repeat(14),
  google: 'AI' + 'za' + 'Sy' + 'A1b2C3d4'.repeat(4) + 'q',
  privateKey: '-----BEGIN ' + 'RSA PRIVATE KEY-----\nMIIB' + 'A'.repeat(20) + '\n-----END ' + 'RSA PRIVATE KEY-----',
  opensshKey: '-----BEGIN ' + 'OPENSSH PRIVATE KEY-----',
  jwt: 'eyJ' + 'hbGciOiJIUzI1NiJ9' + '.eyJ' + 'zdWIiOiIxMjM0NTY3ODkwIn0' + '.' + 'k'.repeat(20),
  password: 'q7Rt' + 'Zp92' + 'Lm4X' + 'vB8n',
};

const decisionOf = (text, file = 'src/config.ts') => analyzeWrite({ file, texts: [text] })?.decision ?? 'allow';

const DENY = {
  'AWS access key id': `const key = "${FAKE.aws}";`,
  'GitHub token': `GITHUB_TOKEN=${FAKE.github}`,
  'GitHub fine-grained token': `token: ${FAKE.githubPat}`,
  'Slack token': `slack = '${FAKE.slack}'`,
  'Stripe live key': `STRIPE_KEY=${FAKE.stripe}`,
  'Google API key': `apiKey: ${FAKE.google}`,
  'RSA private key block': FAKE.privateKey,
  'OpenSSH private key block': FAKE.opensshKey,
};

const ASK = {
  JWT: `Authorization: Bearer ${FAKE.jwt}`,
  'quoted password': `const password = "${FAKE.password}";`,
  'api_key in YAML': `api_key: '${FAKE.password}'`,
  'client secret in JSON': `{"client_secret": "${FAKE.password}"}`,
  'DB_PASSWORD env line': `DB_PASSWORD="${FAKE.password}"`,
};

const ALLOW = {
  'plain code': 'export function add(a, b) { return a + b; }',
  'env reference': 'const apiKey = process.env.API_KEY;',
  'template variable': 'api_key: "${API_KEY}"',
  'angle placeholder': 'password: "<your-password-here>"',
  changeme: 'DB_PASSWORD="changeme-changeme"',
  'your- placeholder': 'token = "your-token-goes-here"',
  'xxx placeholder': 'secret: "xxxxxxxxxxxxxxxx"',
  'example value': 'api_key = "example-key-123456"',
  'short value': 'password: "short"',
  'unquoted schema': 'password: z.string().min(12)',
  'token URL': 'token_url: "https://auth.example.com/oauth/token"',
  'AWS documentation example id': 'AKIA' + 'IOSFODNN7' + 'EXAMPLE',
  'prose about tokens': 'Tokens start with ghp_ and are 40 characters long.',
};

describe('secret scanner decisions', () => {
  for (const [name, text] of Object.entries(DENY)) test(`denies: ${name}`, () => assert.equal(decisionOf(text), 'deny'));
  for (const [name, text] of Object.entries(ASK)) test(`asks: ${name}`, () => assert.equal(decisionOf(text), 'ask'));
  for (const [name, text] of Object.entries(ALLOW)) test(`allows: ${name}`, () => assert.equal(decisionOf(text), 'allow'));

  test('deny outranks ask in the same write', () => {
    assert.equal(decisionOf(`${ASK.JWT}\n${DENY['AWS access key id']}`), 'deny');
  });
  test('findings report the line, not the value', () => {
    const [f] = scanText(`line one\nline two\nkey=${FAKE.aws}`);
    assert.equal(f.line, 3);
    assert.ok(!JSON.stringify(f).includes(FAKE.aws));
  });
  test('templates and fixtures are exempt', () => {
    for (const file of ['.env.example', 'config/app.env.example', 'settings.sample', 'tests/fixtures/keys.txt', 'src/__fixtures__/a.json']) {
      assert.ok(isExemptPath(file), file);
      assert.equal(decisionOf(DENY['GitHub token'], file), 'allow', file);
    }
    for (const file of ['.env', 'src/example.ts', 'docs/setup.md']) assert.ok(!isExemptPath(file), file);
  });
  test('docs are scanned', () => assert.equal(decisionOf(DENY['Stripe live key'], 'docs/setup.md'), 'deny'));
});

const run = (payload, { args = [], env = {} } = {}) => {
  const r = spawnSync('node', [HOOK, ...args], {
    input: typeof payload === 'string' ? payload : JSON.stringify(payload),
    encoding: 'utf8', env: { ...process.env, SECRET_SCAN_MODE: '', ...env },
  });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
};
const reasonOf = (stdout) => {
  const p = JSON.parse(stdout);
  return p.hookSpecificOutput?.permissionDecisionReason ?? p.permissionDecisionReason;
};
const decisionFrom = (stdout) => {
  if (!stdout.trim()) return 'allow';
  const p = JSON.parse(stdout);
  return p.hookSpecificOutput?.permissionDecision ?? p.permissionDecision;
};

describe('Claude Code hook contract', () => {
  test('Write: denies, names rule and file, never echoes the secret', () => {
    const r = run({ tool_name: 'Write', tool_input: { file_path: 'src/aws.ts', content: `x\nconst k = "${FAKE.aws}";` } });
    assert.equal(r.status, 0);
    const payload = JSON.parse(r.stdout);
    assert.equal(payload.hookSpecificOutput.hookEventName, 'PreToolUse');
    assert.equal(payload.hookSpecificOutput.permissionDecision, 'deny');
    const reason = payload.hookSpecificOutput.permissionDecisionReason;
    assert.match(reason, /src\/aws\.ts:2/);
    assert.match(reason, /aws-access-key-id/);
    for (const secret of Object.values(FAKE)) assert.ok(!r.stdout.includes(secret) && !r.stderr.includes(secret));
  });
  test('Edit scans new_string only', () => {
    assert.equal(decisionFrom(run({ tool_name: 'Edit', tool_input: { file_path: 'a.ts', old_string: 'x', new_string: `t=${FAKE.github}` } }).stdout), 'deny');
    assert.equal(decisionFrom(run({ tool_name: 'Edit', tool_input: { file_path: 'a.ts', old_string: `t=${FAKE.github}`, new_string: 't=process.env.T' } }).stdout), 'allow');
  });
  test('MultiEdit scans every edit', () => {
    const edits = [{ old_string: 'a', new_string: 'b' }, { old_string: 'c', new_string: FAKE.privateKey }];
    assert.equal(decisionFrom(run({ tool_name: 'MultiEdit', tool_input: { file_path: 'k.pem', edits } }).stdout), 'deny');
  });
  test('ask-tier stays ask for Claude Code', () => {
    const r = run({ tool_name: 'Write', tool_input: { file_path: 'a.ts', content: ASK['quoted password'] } });
    assert.equal(decisionFrom(r.stdout), 'ask');
    assert.ok(!r.stdout.includes(FAKE.password));
  });
  test('clean writes and other tools print nothing', () => {
    assert.equal(run({ tool_name: 'Write', tool_input: { file_path: 'a.ts', content: ALLOW['plain code'] } }).stdout, '');
    assert.equal(run({ tool_name: 'Bash', tool_input: { command: `echo ${FAKE.aws}` } }).stdout, '');
  });
  test('malformed input is allowed silently with exit 0', () => {
    for (const input of ['not json', '', 'null', '[]', '{"tool_name":"Write"}', '{"tool_name":"Write","tool_input":"x"}']) {
      const r = run(input);
      assert.equal(r.status, 0, input);
      assert.equal(r.stdout, '', input);
    }
  });
  test('SECRET_SCAN_MODE=warn never blocks, warns without the secret', () => {
    const r = run({ tool_name: 'Write', tool_input: { file_path: 'a.ts', content: FAKE.stripe } }, { env: { SECRET_SCAN_MODE: 'warn' } });
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /WARNING .*stripe-live-key/);
    assert.ok(!r.stderr.includes(FAKE.stripe));
  });
});

describe('Copilot contract', () => {
  test('create with file_text is denied at top level', () => {
    const r = run({ toolName: 'create', toolArgs: JSON.stringify({ path: 'cfg.yml', file_text: `key: ${FAKE.google}` }) });
    assert.equal(r.status, 0);
    const payload = JSON.parse(r.stdout);
    assert.deepEqual(Object.keys(payload).sort(), ['permissionDecision', 'permissionDecisionReason']);
    assert.equal(payload.permissionDecision, 'deny');
    assert.match(payload.permissionDecisionReason, /cfg\.yml/);
    assert.ok(!r.stdout.includes(FAKE.google));
  });
  test('edit scans new_str, not old_str', () => {
    assert.equal(decisionFrom(run({ toolName: 'edit', toolArgs: { path: 'a', old_str: 'x', new_str: FAKE.slack } }).stdout), 'deny');
    assert.equal(decisionFrom(run({ toolName: 'edit', toolArgs: { path: 'a', old_str: FAKE.slack, new_str: 'x' } }).stdout), 'allow');
  });
  test('unknown field names are still scanned', () => {
    assert.equal(decisionFrom(run({ toolName: 'str_replace_editor', toolArgs: { path: 'a', contents: { body: FAKE.aws } } }).stdout), 'deny');
  });
  test('ask-tier is denied with a human-must-confirm reason', () => {
    const payload = JSON.parse(run({ toolName: 'create', toolArgs: { path: 'a', file_text: ASK.JWT } }).stdout);
    assert.equal(payload.permissionDecision, 'deny');
    assert.match(payload.permissionDecisionReason, /human must confirm/);
  });
  test('read-only Copilot tools are ignored', () => {
    assert.equal(run({ toolName: 'view', toolArgs: { path: FAKE.aws } }).stdout, '');
  });
  test('the wrapper runs the scanner with the same decision', () => {
    const r = spawnSync('bash', [WRAPPER, 'secret-scanner'], {
      input: JSON.stringify({ toolName: 'create', toolArgs: { path: 'a', file_text: FAKE.github } }),
      encoding: 'utf8', env: { ...process.env, SECRET_SCAN_MODE: '', CLAUDE_PROJECT_DIR: os.tmpdir() },
    });
    assert.equal(r.status, 0);
    assert.equal(JSON.parse(r.stdout).permissionDecision, 'deny');
  });
});
