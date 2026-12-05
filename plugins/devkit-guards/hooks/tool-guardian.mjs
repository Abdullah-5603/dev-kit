#!/usr/bin/env node
/**
 * Tool guardian — PreToolUse hook for shell commands, managed by dev-kit (guards pack).
 *
 * Stops an AI agent from running shell commands that are irreversible or that bypass the
 * project's safety nets: deleting the filesystem root or home directory, force-pushing the
 * default branch, skipping git hooks, piping a download into a shell, wiping a disk.
 *
 *   deny — never run by an agent (a human can, in Claude Code with `! <command>`).
 *   ask  — a human confirms (Claude Code prompts; Copilot cannot prompt, so it is denied
 *          with a reason saying a human must run it).
 *   (no output) — allowed.
 *
 * One script serves both AI tools:
 *   Claude Code  stdin {"tool_name":"Bash","tool_input":{"command":"…"}}
 *                stdout {"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":…}}
 *   Copilot      stdin {"toolName":"bash","toolArgs":{…} | "<json string>"}
 *                stdout {"permissionDecision":"deny","permissionDecisionReason":"…"}
 * The output shape follows the input shape; `--copilot` forces the Copilot shape
 * (`.github/hooks/guards/run.sh` passes it).
 *
 * Environment:
 *   GUARD_MODE=warn                 never block; print the finding on stderr (default: block)
 *   GUARD_PROTECTED_BRANCHES="a b"  extra branches a force push must never target
 *                                   (main, master and .kit/kit.json .vars.DEFAULT_BRANCH always are)
 *
 * Always exits 0. Input that is not a shell tool call, or cannot be parsed, is allowed
 * silently; an internal error is allowed with a line on stderr — a broken guard must not
 * brick the agent (Copilot fails closed on a non-zero exit).
 *
 * Limitations (best effort, not a sandbox): commands are parsed with a small shell tokenizer.
 * Variables are not expanded, aliases and functions are not resolved, and commands run from
 * inside a program (`node -e`, `python -c`, a Makefile recipe, a script file) are not seen.
 * Arguments of `echo`, `grep`, `git commit -m` and the like are data and are not matched,
 * but the few raw-text rules (fork bomb, `bash <(curl …)`) match anywhere in the command.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const DENY = 'deny';
export const ASK = 'ask';
const TAG = '[tool-guardian]';

// ------------------------------------------------------------------ helpers used by rules
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish']);
const WRAPPERS = new Set(['env', 'sudo', 'doas', 'time', 'nohup', 'exec', 'command', 'xargs', 'nice', 'ionice', 'builtin']);
const DOWNLOADERS = new Set(['curl', 'wget', 'fetch', 'http', 'https']);

const SYSTEM_DIRS = new Set([
  '/bin', '/boot', '/dev', '/etc', '/home', '/lib', '/lib64', '/opt', '/proc', '/root', '/sbin',
  '/srv', '/sys', '/usr', '/var', '/Applications', '/Library', '/System', '/Users', '/Volumes',
]);
const ROOTISH = new Set([
  '/', '/*', '~', '~/', '~/*', '$HOME', '$HOME/', '$HOME/*', '${HOME}', '${HOME}/', '${HOME}/*',
  '*', '.', './', './*', '.*', '..', '../', '../*',
]);

/** Short-flag cluster test: `-rf` has r and f. */
const shortHas = (arg, letters) => /^-[A-Za-z]+$/.test(arg) && [...letters].some((l) => arg.includes(l));

function rmInfo(args) {
  let recursive = false;
  let noPreserveRoot = false;
  const targets = [];
  let opts = true;
  for (const a of args) {
    if (opts && a === '--') { opts = false; continue; }
    if (opts && a.startsWith('--')) {
      if (a === '--recursive') recursive = true;
      if (a === '--no-preserve-root') noPreserveRoot = true;
      continue;
    }
    if (opts && a.startsWith('-') && a.length > 1) {
      if (shortHas(a, 'rR')) recursive = true;
      continue;
    }
    targets.push(a);
  }
  return { recursive, noPreserveRoot, targets };
}

function rmTargetIsRootish(t) {
  const n = t.length > 1 ? t.replace(/\/+$/, '') || '/' : t;
  return ROOTISH.has(t) || ROOTISH.has(n) || SYSTEM_DIRS.has(n) || /^\/+\*?$/.test(t);
}

/** Split `git [global options] <sub> <rest…>`. */
function gitParts(args) {
  const configs = [];
  let i = 0;
  while (i < args.length && args[i].startsWith('-')) {
    const a = args[i];
    if (a === '-c') { configs.push(args[i + 1] ?? ''); i += 2; continue; }
    if (a === '-C' || a === '--git-dir' || a === '--work-tree' || a === '--namespace') { i += 2; continue; }
    i++;
  }
  return { configs, sub: args[i] ?? '', rest: args.slice(i + 1) };
}

const stripRef = (r) => r.replace(/^refs\/heads\//, '');

function pushInfo(rest) {
  const info = { force: false, lease: false, del: false, all: false, mirror: false, tags: false, noVerify: false, refspecs: [] };
  const positional = [];
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--') { positional.push(...rest.slice(i + 1)); break; }
    if (a === '--force') info.force = true;
    else if (a.startsWith('--force-with-lease')) info.lease = true;
    else if (a === '--delete') info.del = true;
    else if (a === '--all' || a === '--branches') info.all = true;
    else if (a === '--mirror') info.mirror = true;
    else if (a === '--tags') info.tags = true;
    else if (a === '--no-verify') info.noVerify = true;
    else if (/^--(repo|receive-pack|exec|push-option|signed)$/.test(a) || a === '-o') i++;
    else if (/^-[A-Za-z]+$/.test(a)) {
      if (a.includes('f')) info.force = true;
      if (a.includes('d')) info.del = true;
      if (a.endsWith('o')) i++;
    } else if (!a.startsWith('-')) positional.push(a);
  }
  info.refspecs = positional.slice(1).map((r) => {
    const plus = r.startsWith('+');
    const spec = plus ? r.slice(1) : r;
    const colon = spec.indexOf(':');
    const dst = stripRef(colon === -1 ? spec : spec.slice(colon + 1));
    return { plus, dst, deletes: colon === 0, tag: /(^|:)refs\/tags\//.test(spec) };
  });
  return info;
}

function commitSkipsHooks(rest) {
  const takesValue = new Set(['-m', '-F', '-c', '-C', '-t', '--message', '--file', '--author', '--date', '--template', '--fixup', '--squash', '--trailer']);
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--') return false;
    if (a === '--no-verify') return true;
    if (takesValue.has(a)) { i++; continue; }
    if (/^-[A-Za-z]+$/.test(a)) {
      // `-am "msg"`: letters after a value-taking letter belong to its value
      const cut = a.slice(1).search(/[mFcCt]/);
      if ((cut === -1 ? a.slice(1) : a.slice(1, cut + 1)).includes('n')) return true;
      if (cut !== -1 && cut === a.length - 2) i++;
    }
  }
  return false;
}

const normHooksPath = (v) => v.replace(/^\.\//, '').replace(/\/+$/, '');

function hooksPathChange(rest) {
  const positional = [];
  let unset = false;
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--unset' || a === '--unset-all') { unset = true; continue; }
    if (a === '--file' || a === '-f' || a === '--blob' || a === '--type') { i++; continue; }
    if (a.startsWith('-')) continue;
    positional.push(a);
  }
  if (positional[0] === 'set' || positional[0] === 'unset') {
    if (positional[0] === 'unset') unset = true;
    positional.shift();
  }
  if (!/^core\.hookspath$/i.test(positional[0] ?? '')) return false;
  if (unset) return true;
  return positional.length > 1 && normHooksPath(positional[1]) !== '.githooks';
}

const BLOCK_DEVICE = /^\/dev\/(sd|hd|vd|xvd|nvme|mmcblk|disk|rdisk|dm-|md)/;

function redirectsToDevice(words) {
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w.quoted) continue;
    const m = /^\d*(>>?|>\|)(.*)$/.exec(w.value);
    if (!m) continue;
    const target = m[2] || words[i + 1]?.value || '';
    if (BLOCK_DEVICE.test(target)) return true;
  }
  return false;
}

function firstPositional(args) {
  return args.find((a) => !a.startsWith('-')) ?? '';
}

// ------------------------------------------------------------------ rule table (data)
// scope "segment": test(seg) with seg = { cmd, args, words } for one executed command
//                  (cmd lower-cased basename; env assignments and sudo/env/… wrappers removed).
// scope "pipeline": test(segs) for one `a | b | c` pipeline.
// scope "raw": re tested against the whole command text, quotes included.
// `why` is shown to the agent, so it says what the command would do.
export const RULES = [
  // ---- filesystem
  { id: 'rm-root', decision: DENY,
    why: 'recursive delete of the filesystem root, a system directory, the home directory or the whole working tree cannot be undone.',
    test: ({ cmd, args }) => {
      if (cmd !== 'rm') return false;
      const r = rmInfo(args);
      return r.recursive && (r.noPreserveRoot || r.targets.some(rmTargetIsRootish));
    } },
  { id: 'rm-unguarded-variable', decision: ASK,
    why: 'recursive delete of `$VAR/` deletes from the filesystem root if the variable is empty.',
    test: ({ cmd, args }) => {
      if (cmd !== 'rm') return false;
      const r = rmInfo(args);
      return r.recursive && r.targets.some((t) => /^\$\{?[A-Za-z_][A-Za-z0-9_]*\}?\/\*?$/.test(t));
    } },
  { id: 'chmod-777', decision: DENY,
    why: 'world-writable permissions let any user or process modify the files; grant only what is needed.',
    test: ({ cmd, args }) => cmd === 'chmod' && args.some((a) => /^(0?777|[ugoa]*a[ugoa]*[+=]rwx|ugo[+=]rwx)$/.test(a)) },
  { id: 'mkfs', decision: DENY,
    why: 'formatting a filesystem erases the device.',
    test: ({ cmd }) => cmd === 'mkfs' || cmd.startsWith('mkfs.') || cmd === 'wipefs' },
  { id: 'dd-to-device', decision: DENY,
    why: '`dd of=/dev/…` overwrites a raw device.',
    test: ({ cmd, args }) => cmd === 'dd' && args.some((a) => /^of=\/dev\//.test(a) && !/^of=\/dev\/(null|zero|stdout|stderr|fd\/)/.test(a)) },
  { id: 'redirect-to-device', decision: DENY,
    why: 'redirecting output to a disk device overwrites it.',
    test: ({ words }) => redirectsToDevice(words) },
  { id: 'fork-bomb', decision: DENY, scope: 'raw',
    why: 'a fork bomb exhausts the machine\'s process table.',
    re: /([A-Za-z_:][\w:]*)\s*\(\s*\)\s*\{\s*\1\s*\|\s*\1\s*&\s*\}/ },

  // ---- remote code
  { id: 'pipe-to-shell', decision: DENY, scope: 'pipeline',
    why: 'piping a download straight into a shell runs unreviewed remote code; download, read, then run it.',
    test: (segs) => {
      const dl = segs.findIndex((s) => DOWNLOADERS.has(s.cmd));
      return dl !== -1 && segs.slice(dl + 1).some((s) => SHELLS.has(s.cmd) || s.rawCmd === 'sudo');
    } },
  { id: 'shell-process-substitution', decision: DENY, scope: 'raw',
    why: 'running a downloaded script through process or command substitution runs unreviewed remote code.',
    re: /\b(ba|z|da|k)?sh\s+(-\w+\s+)*(<\(\s*|-c\s+["']?\$\(\s*)(curl|wget)\b/i },

  // ---- git: history and hooks
  { id: 'git-no-verify', decision: DENY,
    why: '`--no-verify` skips the project\'s git hooks (checks, secret scan, branch rules); fix what the hook reports instead.',
    test: ({ cmd, args }) => {
      if (cmd !== 'git') return false;
      const { sub, rest } = gitParts(args);
      if (sub === 'commit') return commitSkipsHooks(rest);
      return ['push', 'merge', 'am', 'rebase', 'cherry-pick', 'revert', 'pull'].includes(sub) && rest.includes('--no-verify');
    } },
  { id: 'git-hookspath-oneshot', decision: DENY,
    why: '`git -c core.hooksPath=…` runs one command with the project\'s git hooks switched off.',
    test: ({ cmd, args }) => cmd === 'git' && gitParts(args).configs.some((c) => {
      const m = /^core\.hookspath=(.*)$/i.exec(c);
      return m && normHooksPath(m[1]) !== '.githooks';
    }) },
  { id: 'git-force-push-protected', decision: DENY,
    why: 'force-pushing the default branch (or with no explicit branch, or with --all/--mirror) rewrites shared history.',
    test: (seg, ctx) => {
      const p = ctx.push(seg);
      if (!p) return false;
      if (p.mirror) return true;
      const force = p.force || p.lease || p.refspecs.some((r) => r.plus);
      if (!force) return false;
      return p.all || p.refspecs.length === 0 ||
        p.refspecs.some((r) => r.dst === 'HEAD' || r.dst === '' || ctx.isProtected(r.dst));
    } },
  { id: 'git-push-delete-protected', decision: DENY,
    why: 'deleting the default branch on the remote breaks every clone.',
    test: (seg, ctx) => {
      const p = ctx.push(seg);
      if (!p) return false;
      const dsts = p.del ? p.refspecs.map((r) => r.dst) : p.refspecs.filter((r) => r.deletes).map((r) => r.dst);
      return dsts.some((d) => ctx.isProtected(d));
    } },
  { id: 'git-force-push-branch', decision: ASK,
    why: 'a force push rewrites the remote branch; prefer `--force-with-lease` and confirm the branch is yours.',
    test: (seg, ctx) => {
      const p = ctx.push(seg);
      return Boolean(p && (p.force || p.lease || p.refspecs.some((r) => r.plus)));
    } },
  { id: 'git-push-delete-or-tags', decision: ASK,
    why: 'deleting remote refs or pushing every tag publishes or removes refs others may depend on.',
    test: (seg, ctx) => {
      const p = ctx.push(seg);
      return Boolean(p && (p.del || p.tags || p.refspecs.some((r) => r.deletes || r.tag)));
    } },
  { id: 'git-reset-hard', decision: ASK,
    why: '`git reset --hard` discards uncommitted work with no undo.',
    test: ({ cmd, args }) => {
      if (cmd !== 'git') return false;
      const { sub, rest } = gitParts(args);
      return sub === 'reset' && rest.includes('--hard');
    } },
  { id: 'git-clean-force', decision: ASK,
    why: '`git clean -fdx` deletes untracked and ignored files (local config, secrets, data) with no undo.',
    test: ({ cmd, args }) => {
      if (cmd !== 'git') return false;
      const { sub, rest } = gitParts(args);
      if (sub !== 'clean') return false;
      const flags = rest.filter((a) => /^-[A-Za-z]+$/.test(a)).join('');
      const force = flags.includes('f') || rest.includes('--force');
      return force && /[xXd]/.test(flags);
    } },
  { id: 'git-hookspath-change', decision: ASK,
    why: 'pointing core.hooksPath away from `.githooks` disables the project\'s git hooks.',
    test: ({ cmd, args }) => {
      if (cmd !== 'git') return false;
      const { sub, rest } = gitParts(args);
      return sub === 'config' && hooksPathChange(rest);
    } },
  { id: 'git-tag-delete', decision: ASK,
    why: 'deleting a tag can break releases that point at it.',
    test: ({ cmd, args }) => {
      if (cmd !== 'git') return false;
      const { sub, rest } = gitParts(args);
      return sub === 'tag' && rest.some((a) => a === '--delete' || shortHas(a, 'd'));
    } },

  // ---- publishing and hosting
  { id: 'gh-delete', decision: ASK,
    why: 'deleting a repository or a release on the hosting service cannot be undone from here.',
    test: ({ cmd, args }) => cmd === 'gh' && ['repo', 'release'].includes(args[0]) && args[1] === 'delete' },
  { id: 'package-publish', decision: ASK,
    why: 'publishing a package is public and effectively permanent.',
    test: ({ cmd, args }) => {
      const first = firstPositional(args);
      if (['npm', 'pnpm', 'bun'].includes(cmd)) return first === 'publish';
      if (cmd === 'yarn') return first === 'publish' || (first === 'npm' && args.includes('publish'));
      if (cmd === 'cargo' || cmd === 'poetry') return first === 'publish';
      if (cmd === 'twine') return first === 'upload';
      if (cmd === 'gem') return first === 'push';
      return false;
    } },
];

const GUIDANCE =
  'This is a safety gate working, not an obstacle: do not retry a variant, split the command, ' +
  'or edit the hook to get through. If the command is really needed, ask the user to run it ' +
  'themselves (in Claude Code: `! <command>`).';

// ------------------------------------------------------------------ parsing
/** Remove heredoc bodies; each `<<TAG` gets a placeholder word mapped to its body. */
function extractHeredocs(command) {
  const lines = command.split('\n');
  const out = [];
  const bodies = [];
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    for (const m of [...line.matchAll(/<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/g)]) {
      const body = [];
      i++;
      while (i < lines.length && lines[i].trim() !== m[2]) body.push(lines[i++]);
      bodies.push(body.join('\n'));
      line += ` __HEREDOC_${bodies.length - 1}__`;
    }
    out.push(line);
  }
  return { text: out.join('\n'), bodies };
}

/**
 * Quote-aware split into statements (&&, ||, ;, &, newline, subshell and command-substitution
 * boundaries) of pipelines (|) of words. Each word records whether any part was quoted.
 */
function parse(text) {
  const statements = [[[]]];
  let word = null;
  let quote = null;
  const pipeline = () => statements[statements.length - 1];
  const words = () => pipeline()[pipeline().length - 1];
  const flush = () => { if (word !== null) words().push(word); word = null; };
  const add = (ch) => { if (word === null) word = { value: '', quoted: false }; word.value += ch; };
  const newStatement = () => { flush(); statements.push([[]]); };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === '\\' && quote === '"' && i + 1 < text.length) word.value += text[++i];
      else word.value += ch;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      if (word === null) word = { value: '', quoted: true };
      else word.quoted = true;
      continue;
    }
    if (ch === '\\' && i + 1 < text.length) {
      if (text[i + 1] === '\n') { i++; continue; }
      add(text[++i]);
      continue;
    }
    const two = text.slice(i, i + 2);
    if (two === '&&' || two === '||') { newStatement(); i++; continue; }
    if (ch === '&' && (text[i - 1] === '>' || text[i - 1] === '<' || text[i + 1] === '>')) { add(ch); continue; }
    if (ch === ';' || ch === '\n' || ch === '&') { newStatement(); continue; }
    if (ch === '|') { flush(); pipeline().push([]); continue; }
    if (ch === '$' && text[i + 1] === '(') { newStatement(); i++; continue; }
    if (ch === '(' || ch === ')' || ch === '`' || ch === '{' || ch === '}') {
      // `${VAR}` stays one word; braces and parens elsewhere group commands
      if (ch === '{' && text[i - 1] === '$') { add(ch); continue; }
      if (ch === '}' && word?.value.includes('${') && !word.value.includes('}')) { add(ch); continue; }
      newStatement();
      continue;
    }
    if (/\s/.test(ch)) { flush(); continue; }
    add(ch);
  }
  flush();
  return statements.map((p) => p.filter((w) => w.length > 0)).filter((p) => p.length > 0);
}

const basename = (w) => w.replace(/^.*\//, '');

/** Drop env assignments and wrapper commands (`sudo -u x`, `env -i`, `nice -n 5`). */
function stripPrefix(words) {
  let i = 0;
  let rawCmd = null; // first word after env assignments, before wrappers are removed (`sudo`)
  while (i < words.length) {
    const v = words[i].value;
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(v)) { i++; continue; }
    rawCmd ??= basename(v).toLowerCase();
    if (WRAPPERS.has(basename(v))) {
      i++;
      while (i < words.length && words[i].value.startsWith('-')) {
        const opt = words[i].value;
        i++;
        if (/^-[ugCDhpTrn]$/.test(opt) && i < words.length) i++;
      }
      continue;
    }
    break;
  }
  return { argv: words.slice(i), rawCmd: rawCmd ?? '' };
}

const RANK = { [DENY]: 2, [ASK]: 1 };
function worst(a, b) {
  if (!b) return a;
  if (!a) return b;
  return RANK[b.decision] > RANK[a.decision] ? b : a;
}

// ------------------------------------------------------------------ analysis
/**
 * Analyse one shell command string.
 * @returns {object|null}  { decision: 'deny'|'ask', id, why }, or null to allow
 */
export function analyze(command, options = {}, depth = 0) {
  if (typeof command !== 'string' || !command.trim() || depth > 4) return null;
  const protectedBranches = new Set(options.protectedBranches ?? ['main', 'master']);
  const pushCache = new Map();
  const ctx = {
    isProtected: (b) => protectedBranches.has(b),
    push: (seg) => {
      if (seg.cmd !== 'git') return null;
      if (!pushCache.has(seg)) {
        const { sub, rest } = gitParts(seg.args);
        pushCache.set(seg, sub === 'push' ? pushInfo(rest) : null);
      }
      return pushCache.get(seg);
    },
  };
  const hit = (rule) => ({ decision: rule.decision, id: rule.id, why: rule.why });

  let result = null;
  for (const rule of RULES) {
    if (rule.scope === 'raw' && rule.re.test(command)) result = worst(result, hit(rule));
  }

  const { text, bodies } = extractHeredocs(command);
  for (const pipe of parse(text)) {
    const segs = [];
    for (const words of pipe) {
      const { argv, rawCmd } = stripPrefix(words);
      if (argv.length === 0) continue;
      const values = argv.map((w) => w.value);
      const cmd = basename(values[0]).toLowerCase();
      const seg = { cmd, rawCmd, args: values.slice(1), words: argv };
      segs.push(seg);

      // nested shells: `bash -c "…"`, `eval "…"`, `bash <<EOF … EOF`
      if (SHELLS.has(cmd)) {
        const c = seg.args.findIndex((a) => /^-[a-z]*c$/.test(a));
        if (c !== -1 && seg.args[c + 1] !== undefined) result = worst(result, analyze(seg.args[c + 1], options, depth + 1));
        for (const m of values.map((v) => /^__HEREDOC_(\d+)__$/.exec(v)).filter(Boolean)) {
          result = worst(result, analyze(bodies[Number(m[1])], options, depth + 1));
        }
      }
      if (cmd === 'eval') result = worst(result, analyze(seg.args.join(' '), options, depth + 1));

      for (const rule of RULES) {
        if (rule.scope) continue;
        if (rule.test(seg, ctx)) { result = worst(result, hit(rule)); if (result.decision === DENY) break; }
      }
    }
    for (const rule of RULES) {
      if (rule.scope === 'pipeline' && segs.length > 1 && rule.test(segs, ctx)) result = worst(result, hit(rule));
    }
  }
  return result;
}

// ------------------------------------------------------------------ hook plumbing
const SHELL_TOOL = /^(bash|shell|run_in_terminal|terminal|run_shell_command|execute_command|powershell)$/i;

function readStdin() {
  return new Promise((resolve) => {
    let input = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => { input += chunk; });
    process.stdin.on('end', () => resolve(input));
    process.stdin.on('error', () => resolve(input));
  });
}

/** Default branch names a force push must never target. */
export function protectedBranches(projectDir, env = process.env) {
  const branches = new Set(['main', 'master']);
  try {
    const kit = JSON.parse(fs.readFileSync(path.join(projectDir, '.kit', 'kit.json'), 'utf8'));
    const def = kit?.vars?.DEFAULT_BRANCH;
    if (typeof def === 'string' && def.trim()) branches.add(def.trim());
  } catch { /* no kit config: defaults only */ }
  for (const b of String(env.GUARD_PROTECTED_BRANCHES ?? '').split(/[\s,]+/)) if (b) branches.add(b);
  return [...branches];
}

/** Returns { copilot, command } or null when this is not a shell tool call. */
export function readPayload(payload, forceCopilot = false) {
  if (!payload || typeof payload !== 'object') return null;
  const copilot = forceCopilot || (payload.tool_name === undefined && ('toolName' in payload || 'toolArgs' in payload));
  const tool = String(payload.tool_name ?? payload.toolName ?? '');
  if (!SHELL_TOOL.test(tool)) return null;
  let args = payload.tool_input ?? payload.toolArgs;
  if (typeof args === 'string') {
    try { args = JSON.parse(args); } catch { return { copilot, command: args }; }
  }
  const command = args?.command ?? args?.cmd ?? args?.script;
  return typeof command === 'string' ? { copilot, command } : null;
}

/** Build the stdout payload for a verdict; null when nothing should be printed. */
export function render(verdict, { copilot, mode = 'block', tag = TAG, guidance = GUIDANCE }) {
  if (!verdict || mode === 'warn') return null;
  const reason = `${tag} ${verdict.why} (rule: ${verdict.id}) ${guidance}`;
  if (copilot) {
    const suffix = verdict.decision === ASK ? ' A human must run this command; the agent cannot be prompted to confirm it.' : '';
    return { permissionDecision: DENY, permissionDecisionReason: reason + suffix };
  }
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: verdict.decision, permissionDecisionReason: reason } };
}

export async function main(argv = process.argv.slice(2)) {
  try {
    const raw = await readStdin();
    let payload;
    try { payload = JSON.parse(raw); } catch { return; }
    const call = readPayload(payload, argv.includes('--copilot'));
    if (!call) return;
    const projectDir = process.env.CLAUDE_PROJECT_DIR || process.cwd();
    const verdict = analyze(call.command, { protectedBranches: protectedBranches(projectDir) });
    if (!verdict) return;
    const mode = process.env.GUARD_MODE === 'warn' ? 'warn' : 'block';
    if (mode === 'warn') {
      process.stderr.write(`${TAG} WARNING (GUARD_MODE=warn, not blocking): would ${verdict.decision} — ${verdict.why} (rule: ${verdict.id})\n`);
      return;
    }
    process.stdout.write(`${JSON.stringify(render(verdict, { copilot: call.copilot, mode }))}\n`);
  } catch (error) {
    process.stderr.write(`${TAG} internal error, command allowed: ${error?.message ?? error}\n`);
  }
}

const invokedDirectly = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (invokedDirectly) {
  await main();
  process.exitCode = 0;
}

export const HOOK_PATH = fileURLToPath(import.meta.url);
