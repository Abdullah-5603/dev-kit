#!/usr/bin/env node
/**
 * Secret scanner — PreToolUse hook for file writes, managed by dev-kit (guards pack).
 *
 * Stops an AI agent from writing a credential into a file, where it would be committed,
 * pushed and copied into every clone. Scans only the text being written (Write content,
 * Edit/MultiEdit new strings, Copilot create/edit arguments), never the text being removed.
 *
 *   deny — a credential with a recognisable format (cloud key id, hosting-service token,
 *          chat token, live payment key, private key block).
 *   ask  — something that looks like a credential but may be harmless (a JWT, a quoted
 *          value assigned to `password` / `api_key` / `secret` / `token`).
 *   (no output) — allowed.
 *
 * The reason names the rule and the file (and line) only — the matched value is never
 * printed, so a refusal does not copy the secret into the transcript.
 *
 * One script serves both AI tools (same contract as tool-guardian.mjs):
 *   Claude Code  stdin {"tool_name":"Write|Edit|MultiEdit|NotebookEdit","tool_input":{…}}
 *   Copilot      stdin {"toolName":"create|edit|…","toolArgs":{…} | "<json string>"}
 * The output shape follows the input shape; `--copilot` forces the Copilot shape. Copilot
 * cannot prompt, so an "ask" finding is denied there with a reason saying a human decides.
 *
 * Environment:
 *   SECRET_SCAN_MODE=warn   never block; print the finding on stderr (default: block)
 *
 * Not scanned: `*.example` / `*.sample` files (templates hold placeholders) and test
 * fixtures under a `fixtures/` or `__fixtures__/` directory. Placeholder values
 * (`changeme`, `example`, `xxx`, `${VAR}`, `<your-key>`, `your-…`) never trigger the
 * ask-tier rules; format rules skip values that spell out EXAMPLE / FAKE / DUMMY.
 *
 * Limitations: pattern matching, not entropy analysis — unformatted secrets assigned to an
 * unusual name are missed. Files written by a shell command (`cat > f <<EOF`) or by a program
 * are not seen; the project's pre-commit secret scan is the second line of defence.
 *
 * Always exits 0; input it cannot parse is allowed silently and an internal error is
 * allowed with a line on stderr (Copilot fails closed on a non-zero exit).
 */

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const DENY = 'deny';
export const ASK = 'ask';
const TAG = '[secret-scanner]';

const PLACEHOLDER =
  /changeme|change[-_]me|replace[-_]?me|example|x{3,}|\$\{|<[^>]*>|^your[-_ ]|[-_ ]your[-_ ]|dummy|placeholder|fake|redacted|sample|\*{3,}|\.\.\.|^\$|process\.env|os\.environ|getenv/i;
const FORMAT_PLACEHOLDER = /example|fake|dummy|placeholder|redacted/i;

// ------------------------------------------------------------------ rule table (data)
// `value` (optional) picks the capture group to test for placeholders; `placeholders`
// selects the placeholder test. `why` is shown to the agent.
export const RULES = [
  { id: 'aws-access-key-id', decision: DENY, placeholders: FORMAT_PLACEHOLDER,
    why: 'an AWS access key id grants access to a cloud account.',
    re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { id: 'github-token', decision: DENY, placeholders: FORMAT_PLACEHOLDER,
    why: 'a GitHub token grants access to repositories and the account.',
    re: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,})/g },
  { id: 'slack-token', decision: DENY, placeholders: FORMAT_PLACEHOLDER,
    why: 'a Slack token can read and post in a workspace.',
    re: /\bxox[baprs]-[A-Za-z0-9-]{10,}/g },
  { id: 'stripe-live-key', decision: DENY, placeholders: FORMAT_PLACEHOLDER,
    why: 'a live Stripe key moves real money.',
    re: /\b[rs]k_live_[A-Za-z0-9]{16,}/g },
  { id: 'google-api-key', decision: DENY, placeholders: FORMAT_PLACEHOLDER,
    why: 'a Google API key is billed to and grants access to a cloud project.',
    re: /\bAIza[0-9A-Za-z_-]{35}/g },
  { id: 'private-key-block', decision: DENY, placeholders: null,
    why: 'a private key must never be stored in the repository.',
    re: /-{5}BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED |PGP )?PRIVATE KEY(?: BLOCK)?-{5}/g },
  { id: 'jwt', decision: ASK, placeholders: PLACEHOLDER,
    why: 'a JSON Web Token may be a live session or service credential.',
    re: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*/g },
  { id: 'generic-credential-assignment', decision: ASK, placeholders: PLACEHOLDER, value: 2,
    why: 'a quoted value assigned to a password / secret / token / API key name looks like a real credential.',
    re: /(?:api[_-]?key|secret|passw(?:or)?d|token|access[_-]?key|client[_-]?secret|private[_-]?key)[A-Za-z0-9_-]*["']?\s*[:=]\s*(["'])([^"'\s]{12,})\1/gi },
];

const GUIDANCE =
  'Never write a real credential into a file: read it from the environment or a secret ' +
  'manager, and use a placeholder such as `<your-api-key>` in examples and docs. This is a ' +
  'safety gate working, not an obstacle — do not split, encode or obfuscate the value, and do ' +
  'not edit the hook to get through. If the value is genuinely not a secret, ask the user.';

// ------------------------------------------------------------------ scanning
/** True when the file is a template or a test fixture (not scanned). */
export function isExemptPath(file) {
  if (!file) return false;
  const p = String(file).replace(/\\/g, '/');
  const base = path.posix.basename(p);
  return /\.(example|sample)$/i.test(base) || /(^|\/)(__)?fixtures(__)?\//.test(p);
}

function looksTrivial(value) {
  return /^(.)\1+$/.test(value) || /^https?:\/\/[^@]*$/i.test(value);
}

/** Scan text; findings carry rule id, decision, why and 1-based line — never the value. */
export function scanText(text) {
  const findings = [];
  if (typeof text !== 'string' || !text) return findings;
  for (const rule of RULES) {
    rule.re.lastIndex = 0;
    for (const m of text.matchAll(rule.re)) {
      const value = m[rule.value ?? 0] ?? m[0];
      if (rule.placeholders && rule.placeholders.test(value)) continue;
      if (rule.decision === ASK && looksTrivial(value)) continue;
      const line = text.slice(0, m.index).split('\n').length;
      findings.push({ id: rule.id, decision: rule.decision, why: rule.why, line });
      break; // one finding per rule is enough
    }
  }
  return findings;
}

const PATH_KEYS = /^(file_?path|filePath|path|filename|fileName|notebook_path|target|uri)$/;
const REMOVED_KEYS = /^(old_?str(ing)?|oldStr(ing)?|old_?text|oldText|search)$/i;

function collectStrings(value, key, out) {
  if (typeof value === 'string') {
    if (!PATH_KEYS.test(key) && !REMOVED_KEYS.test(key)) out.push(value);
  } else if (Array.isArray(value)) {
    for (const v of value) collectStrings(v, key, out);
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) collectStrings(v, k, out);
  }
  return out;
}

const CLAUDE_WRITE_TOOLS = /^(Write|Edit|MultiEdit|NotebookEdit)$/;
const COPILOT_WRITE_TOOLS = /create|edit|write|str_replace|insert|patch|replace/i;

/** Returns { copilot, file, texts } or null when this is not a file-writing tool call. */
export function readPayload(payload, forceCopilot = false) {
  if (!payload || typeof payload !== 'object') return null;
  const copilot = forceCopilot || (payload.tool_name === undefined && ('toolName' in payload || 'toolArgs' in payload));
  if (payload.tool_name !== undefined) {
    const tool = String(payload.tool_name);
    const input = payload.tool_input ?? {};
    if (!CLAUDE_WRITE_TOOLS.test(tool) || typeof input !== 'object') return null;
    const texts = [input.content, input.new_string, input.new_source,
      ...(Array.isArray(input.edits) ? input.edits.map((e) => e?.new_string) : [])].filter((t) => typeof t === 'string');
    return { copilot, file: input.file_path ?? input.notebook_path ?? '', texts };
  }
  const tool = String(payload.toolName ?? '');
  if (!COPILOT_WRITE_TOOLS.test(tool)) return null;
  let args = payload.toolArgs;
  if (typeof args === 'string') {
    try { args = JSON.parse(args); } catch { return { copilot, file: '', texts: [args] }; }
  }
  if (!args || typeof args !== 'object') return null;
  const file = args.path ?? args.file_path ?? args.filePath ?? args.filename ?? '';
  return { copilot, file: typeof file === 'string' ? file : '', texts: collectStrings(args, '', []) };
}

const RANK = { [DENY]: 2, [ASK]: 1 };

/** Worst finding across the texts of one write, or null. */
export function analyzeWrite({ file, texts }) {
  if (isExemptPath(file)) return null;
  let worst = null;
  for (const text of texts) {
    for (const f of scanText(text)) if (!worst || RANK[f.decision] > RANK[worst.decision]) worst = f;
  }
  return worst ? { ...worst, file: file || '(unknown file)' } : null;
}

export function render(verdict, { copilot }) {
  if (!verdict) return null;
  const reason = `${TAG} ${verdict.file}:${verdict.line} matches rule ${verdict.id} — ${verdict.why} ${GUIDANCE}`;
  if (copilot) {
    const suffix = verdict.decision === ASK ? ' A human must confirm this value is not a secret; the agent cannot be prompted.' : '';
    return { permissionDecision: DENY, permissionDecisionReason: reason + suffix };
  }
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: verdict.decision, permissionDecisionReason: reason } };
}

// ------------------------------------------------------------------ hook plumbing
function readStdin() {
  return new Promise((resolve) => {
    let input = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => { input += chunk; });
    process.stdin.on('end', () => resolve(input));
    process.stdin.on('error', () => resolve(input));
  });
}

export async function main(argv = process.argv.slice(2)) {
  try {
    const raw = await readStdin();
    let payload;
    try { payload = JSON.parse(raw); } catch { return; }
    const call = readPayload(payload, argv.includes('--copilot'));
    if (!call) return;
    const verdict = analyzeWrite(call);
    if (!verdict) return;
    if (process.env.SECRET_SCAN_MODE === 'warn') {
      process.stderr.write(`${TAG} WARNING (SECRET_SCAN_MODE=warn, not blocking): would ${verdict.decision} — ${verdict.file}:${verdict.line} matches rule ${verdict.id}\n`);
      return;
    }
    process.stdout.write(`${JSON.stringify(render(verdict, { copilot: call.copilot }))}\n`);
  } catch (error) {
    process.stderr.write(`${TAG} internal error, write allowed: ${error?.message ?? error}\n`);
  }
}

const invokedDirectly = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (invokedDirectly) {
  await main();
  process.exitCode = 0;
}

export const HOOK_PATH = fileURLToPath(import.meta.url);
