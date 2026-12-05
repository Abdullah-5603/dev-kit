#!/usr/bin/env node
/**
 * db-safety guard — Claude Code PreToolUse(Bash) hook, managed by dev-kit (db-safety pack).
 *
 * Gates destructive database commands an agent might run. Prefix-based permission rules
 * cannot see through `DATABASE_URL=… npx tool …`, `cd x && …` or `bash -c "…"`, so this
 * hook parses every command segment instead.
 *
 *   deny — irreversible; an agent never runs it (a human can, with `! <command>`).
 *   ask  — can destroy data depending on the target; the human confirms.
 *   (no output) — allowed.
 *
 * Text that is only data is ignored: commit messages, `gh` bodies, grep patterns, `echo`,
 * heredocs fed to non-database commands. Data piped into a database client IS inspected.
 *
 * Not covered: SQL issued from inside a program (`node -e`, `python -c`, an ORM script).
 * The written rule in the project instructions still applies to those.
 *
 * Extend per project with `.claude/db-safety.json`:
 *   { "deny": ["regex", …], "ask": ["regex", …] }
 * Each regex (case-insensitive) is tested against every executed command segment,
 * env assignments included, e.g. "\\bmy-db-tool\\s+wipe\\b" or "^RESET_ALL=true\\b".
 *
 * Usage:
 *   node db-safety-guard.mjs                    Claude Code hook (stdin: hook JSON)
 *   node db-safety-guard.mjs --format=copilot   GitHub Copilot preToolUse hook
 * A guard that cannot analyse its input asks; it never waves a command through.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const DENY = 'deny';
export const ASK = 'ask';

// ------------------------------------------------------------------ rule tables (data)
// Each rule is tested against one executed command segment: argv joined with spaces, the
// command name reduced to its basename, env assignments and wrappers (sudo, env, …) removed.
export const COMMAND_RULES = [
  // ---- deny: irreversible
  { decision: DENY, re: /\bprisma\s+db\s+push\b.*\s--(accept-data-loss|force-reset)\b/i,
    reason: '`prisma db push --accept-data-loss/--force-reset` destroys data the tool refused to drop.' },
  { decision: DENY, re: /\bprisma\s+migrate\s+reset\b/i,
    reason: '`prisma migrate reset` drops and recreates the database.' },
  { decision: DENY, re: /(^|[\s/])dropdb(\s|$)/,
    reason: '`dropdb` deletes a whole database.' },
  { decision: DENY, re: /\b(mysqladmin|mariadb-admin)\b.*\sdrop\b/i,
    reason: '`mysqladmin drop` deletes a whole database.' },
  { decision: DENY, re: /\b(rails|rake)\s+(\S+\s+)*db:(drop|reset|purge|schema:load|structure:load)\b/i,
    reason: 'Rails `db:drop|reset|purge|schema:load` drops or reloads the database.' },
  { decision: DENY, re: /\b(manage\.py|django-admin)\s+(\S+\s+)*(flush|reset_db|sqlflush)\b/i,
    reason: 'Django `flush`/`reset_db` deletes every row in the database.' },
  { decision: DENY, re: /\balembic\b.*\bdowngrade\s+base\b/i,
    reason: '`alembic downgrade base` reverts every migration (drops the schema).' },
  { decision: DENY, re: /\bknex\b.*\bmigrate:rollback\b.*\s--all\b/i,
    reason: '`knex migrate:rollback --all` reverts every migration.' },
  { decision: DENY, re: /\bsequelize(-cli)?\b.*\bdb:(drop|migrate:undo:all)\b/i,
    reason: '`sequelize db:drop` / `db:migrate:undo:all` deletes the database or its whole schema.' },
  { decision: DENY, re: /\btypeorm(-ts-node-\w+)?\b.*\bschema:drop\b/i,
    reason: '`typeorm schema:drop` drops every table.' },
  { decision: DENY, re: /\bdrizzle-kit\s+drop\b/i,
    reason: '`drizzle-kit drop` deletes migrations and can drop the schema.' },
  { decision: DENY, re: /\bsupabase\s+db\s+reset\b/i,
    reason: '`supabase db reset` recreates the database.' },
  { decision: DENY, re: /\bredis-cli\b.*\bflush(all|db)\b/i,
    reason: '`redis-cli FLUSHALL/FLUSHDB` deletes every key.' },
  { decision: DENY, re: /\bflyway\b.*\bclean\b/i,
    reason: '`flyway clean` drops every object in the schema.' },
  { decision: DENY, re: /\bliquibase\b.*\bdrop-?all\b/i,
    reason: '`liquibase dropAll` drops every object in the schema.' },

  // ---- ask: destructive depending on the target
  { decision: ASK, re: /\bprisma\s+migrate\s+dev\b/i,
    reason: '`prisma migrate dev` can reset the database when migrations drift.' },
  { decision: ASK, re: /\bprisma\s+db\s+push\b/i,
    reason: '`prisma db push` rewrites the schema of whatever database the URL points at.' },
  { decision: ASK, re: /\bprisma\s+db\s+execute\b/i,
    reason: '`prisma db execute` runs arbitrary SQL.' },
  { decision: ASK, re: /\balembic\b.*\bdowngrade\b/i,
    reason: '`alembic downgrade` reverts migrations and can drop columns or tables.' },
  { decision: ASK, re: /\b(rails|rake)\s+(\S+\s+)*db:(rollback|migrate:redo|migrate:down|seed:replant)\b/i,
    reason: 'Rails rollback/redo reverts migrations and can drop columns or tables.' },
  { decision: ASK, re: /\bknex\b.*\bmigrate:(rollback|down)\b/i,
    reason: '`knex migrate:rollback` reverts migrations.' },
  { decision: ASK, re: /\bsequelize(-cli)?\b.*\bdb:migrate:undo\b/i,
    reason: '`sequelize db:migrate:undo` reverts a migration.' },
  { decision: ASK, re: /\btypeorm(-ts-node-\w+)?\b.*\b(migration:revert|schema:sync)\b/i,
    reason: '`typeorm migration:revert` / `schema:sync` can drop columns or tables.' },
  { decision: ASK, re: /\bdrizzle-kit\s+push\b/i,
    reason: '`drizzle-kit push` rewrites the live schema without a migration.' },
  { decision: ASK, re: /\bsupabase\s+db\s+push\b/i,
    reason: '`supabase db push` applies migrations to a remote database.' },
];

// SQL (and SQL-like) text sent to a database client.
export const SQL_RULES = [
  { decision: DENY, re: /\b(DROP\s+(DATABASE|SCHEMA|TABLE)|TRUNCATE)\b/i,
    reason: 'contains DROP DATABASE/SCHEMA/TABLE or TRUNCATE.' },
  { decision: DENY, re: /\.\s*(dropDatabase|drop)\s*\(\s*\)/,
    reason: 'drops a database or collection.' },
  { decision: ASK,
    re: /\b(UPDATE\s+\S+\s+SET|DELETE\s+FROM|INSERT\s+(INTO|OR)|REPLACE\s+INTO|ALTER\s+(TABLE|DATABASE|SCHEMA)|DROP\s+\w+|MERGE\s+INTO)\b/i,
    reason: 'modifies rows or schema (UPDATE/DELETE/INSERT/ALTER/DROP).' },
  { decision: ASK,
    re: /\.\s*(deleteMany|deleteOne|remove|updateMany|updateOne|insertOne|insertMany|replaceOne|findOneAndDelete|findOneAndUpdate|bulkWrite)\s*\(/,
    reason: 'modifies documents (delete/update/insert).' },
];

// Commands whose arguments are data, not something executed against a database.
const DATA_COMMANDS = new Set([
  'git', 'gh', 'echo', 'printf', 'cat', 'grep', 'egrep', 'fgrep', 'rg', 'ag', 'sed', 'awk', 'jq',
  'head', 'tail', 'less', 'more', 'wc', 'sort', 'uniq', 'cut', 'tr', 'diff', 'ls', 'find',
  'tee', 'true', 'false', 'test', '[', 'cd', 'pushd', 'popd', 'mkdir', 'touch', 'zcat', 'gunzip',
]);
const FILE_READERS = new Set(['cat', 'zcat', 'gunzip']);
const WRAPPERS = new Set(['env', 'sudo', 'time', 'nohup', 'exec', 'command', 'xargs', 'nice']);
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash']);
const SQL_CLIENTS = new Set([
  'psql', 'pgcli', 'mysql', 'mariadb', 'mycli', 'sqlite3', 'sqlite', 'litecli', 'duckdb',
  'sqlcmd', 'cockroach', 'clickhouse-client', 'mongosh', 'mongo', 'cqlsh', 'usql',
]);
// Container/remote runners: the client may appear later in argv (`docker exec db psql …`).
const RUNNERS = new Set(['docker', 'podman', 'kubectl', 'ssh', 'heroku', 'fly', 'flyctl']);

const GUIDANCE =
  'If a test database needs a schema sync, use the project\'s sanctioned test command ' +
  '(`make test`), which must verify that its target is a test database. Otherwise stop and ' +
  'ask the user to run the command themselves (in Claude Code: `! <command>`). ' +
  'Never work around this gate.';

// ------------------------------------------------------------------ parsing
/** Remove heredoc bodies; each `<<TAG` gets a placeholder word mapped to its body. */
function extractHeredocs(command) {
  const lines = command.split('\n');
  const out = [];
  const bodies = [];
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    const markers = [...line.matchAll(/<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/g)];
    for (const m of markers) {
      const tag = m[2];
      const body = [];
      i++;
      while (i < lines.length && lines[i].trim() !== tag) body.push(lines[i++]);
      bodies.push(body.join('\n'));
      line += ` __HEREDOC_${bodies.length - 1}__`;
    }
    out.push(line);
  }
  return { text: out.join('\n'), bodies };
}

/** Quote-aware split into statements (&&, ||, ;, &, newline) of pipelines (|) of words. */
function parse(text) {
  const statements = [[[]]];
  let word = null;
  let quote = null;
  const pipeline = () => statements[statements.length - 1];
  const words = () => pipeline()[pipeline().length - 1];
  const flush = () => {
    if (word !== null) words().push(word);
    word = null;
  };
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
      if (word === null) word = { value: '', quoted: false };
      word.value += text[++i];
      continue;
    }
    const two = text.slice(i, i + 2);
    if (two === '&&' || two === '||') { flush(); statements.push([[]]); i++; continue; }
    if (ch === ';' || ch === '\n' || ch === '&') { flush(); statements.push([[]]); continue; }
    if (ch === '|') { flush(); pipeline().push([]); continue; }
    if (ch === '(' || ch === ')' || ch === '`') { flush(); continue; }
    if (ch === '$' && text[i + 1] === '(') { flush(); i++; continue; }
    if (/\s/.test(ch)) { flush(); continue; }
    if (word === null) word = { value: '', quoted: false };
    word.value += ch;
  }
  flush();
  return statements.map((p) => p.filter((w) => w.length > 0)).filter((p) => p.length > 0);
}

const basename = (w) => w.replace(/^.*\//, '');

/** Drop env assignments and wrapper commands; return { env, argv }. */
function stripPrefix(words) {
  const env = [];
  let i = 0;
  while (i < words.length) {
    const v = words[i].value;
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(v)) { env.push(v); i++; continue; }
    if (WRAPPERS.has(basename(v))) {
      i++;
      // wrapper options such as `sudo -u postgres` or `env -i`
      while (i < words.length && words[i].value.startsWith('-')) {
        const opt = words[i].value;
        i++;
        if (/^-[ugCDhpTr]$/.test(opt) && i < words.length) i++;
      }
      continue;
    }
    break;
  }
  return { env, argv: words.slice(i) };
}

function heredocText(words, bodies) {
  return words
    .map((w) => /^__HEREDOC_(\d+)__$/.exec(w.value))
    .filter(Boolean)
    .map((m) => bodies[Number(m[1])])
    .join('\n');
}

const RANK = { [DENY]: 2, [ASK]: 1 };
function worst(a, b) {
  if (!b) return a;
  if (!a) return b;
  return RANK[b.decision] > RANK[a.decision] ? b : a;
}

function firstMatch(rules, text, prefix = '') {
  let result = null;
  for (const rule of rules) {
    if (rule.re.test(text)) result = worst(result, { decision: rule.decision, reason: prefix + rule.reason });
    if (result?.decision === DENY) break;
  }
  return result;
}

// ------------------------------------------------------------------ project extension
/** Load `.claude/db-safety.json` → extra rules. Invalid input makes every command ask. */
export function loadProjectRules(projectDir) {
  const file = path.join(projectDir, '.claude', 'db-safety.json');
  if (!fs.existsSync(file)) return [];
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const rules = [];
  for (const decision of [DENY, ASK]) {
    const list = raw[decision] ?? [];
    if (!Array.isArray(list)) throw new Error(`.claude/db-safety.json: "${decision}" must be an array of regex strings`);
    for (const source of list) {
      rules.push({ decision, re: new RegExp(source, 'i'),
        reason: `matches the project rule /${source}/ in .claude/db-safety.json.` });
    }
  }
  return rules;
}

// ------------------------------------------------------------------ analysis
/**
 * analyze(command, { projectRules }) → { decision: 'deny'|'ask', reason } | null (allow)
 */
export function analyze(command, options = {}, depth = 0) {
  if (typeof command !== 'string' || depth > 3) return null;
  const projectRules = options.projectRules ?? [];
  const { text, bodies } = extractHeredocs(command);
  let result = null;

  for (const pipeline of parse(text)) {
    let clientInPipeline = null;
    let pipelineSql = '';
    let fedFromFile = false;

    for (const words of pipeline) {
      const { env, argv } = stripPrefix(words);
      const values = argv.map((w) => w.value);
      const cmd = argv.length ? basename(values[0]) : '';
      if (projectRules.length && !DATA_COMMANDS.has(cmd)) {
        result = worst(result, firstMatch(projectRules, [...env, ...values].join(' ')));
      }
      if (argv.length === 0) continue;

      if (DATA_COMMANDS.has(cmd)) {
        // Data may still be piped into a database client (`echo "…" | psql`).
        pipelineSql += `\n${values.join(' ')}\n${heredocText(argv, bodies)}`;
        if (FILE_READERS.has(cmd) && values.slice(1).some((v) => !v.startsWith('-') && !v.startsWith('__HEREDOC_'))) {
          fedFromFile = true;
        }
        continue;
      }
      if (SHELLS.has(cmd)) {
        const c = values.indexOf('-c');
        if (c !== -1 && values[c + 1] !== undefined) result = worst(result, analyze(values[c + 1], options, depth + 1));
        continue;
      }

      const normalized = [cmd, ...values.slice(1)].join(' ');
      result = worst(result, firstMatch(COMMAND_RULES, normalized));

      let client = SQL_CLIENTS.has(cmd) ? cmd : null;
      if (!client && RUNNERS.has(cmd)) client = values.map(basename).find((v) => SQL_CLIENTS.has(v)) ?? null;
      if (client) {
        clientInPipeline = client;
        const fromFile =
          values.some((v) => v === '-f' || v.startsWith('--file')) ||
          values.some((v) => (v === '<' || (v.startsWith('<') && !v.startsWith('<<')))) ||
          values.some((v) => /^\.(read|import)\b/.test(v) || /^source\s/i.test(v));
        if (fromFile) {
          result = worst(result, { decision: ASK, reason: `\`${client}\` runs SQL from a file the gate cannot inspect.` });
        }
        pipelineSql += `\n${values.join(' ')}\n${heredocText(argv, bodies)}`;
      }
    }

    if (clientInPipeline) {
      result = worst(result, firstMatch(SQL_RULES, pipelineSql, `Input to \`${clientInPipeline}\` `));
      if (fedFromFile) {
        result = worst(result, { decision: ASK, reason: `\`${clientInPipeline}\` reads SQL piped from a file the gate cannot inspect.` });
      }
    }
  }
  return result;
}

// ------------------------------------------------------------------ hook entry point
function readStdin() {
  return new Promise((resolve) => {
    let input = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => { input += chunk; });
    process.stdin.on('end', () => resolve(input));
  });
}

/** Pull the shell command out of a Claude Code or Copilot hook payload. */
export function commandFromPayload(payload) {
  if (payload?.tool_input && typeof payload.tool_input.command === 'string') return payload.tool_input.command;
  let args = payload?.toolArgs ?? payload?.tool_input;
  if (typeof args === 'string') {
    try { args = JSON.parse(args); } catch { return args; }
  }
  return typeof args?.command === 'string' ? args.command : null;
}

export async function main(argv = process.argv.slice(2)) {
  const copilot = argv.includes('--format=copilot');
  const projectDir = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  let verdict;
  try {
    const payload = JSON.parse(await readStdin());
    const tool = String(payload?.tool_name ?? payload?.toolName ?? '');
    if (copilot && tool && !/^(bash|shell|run_in_terminal|terminal|powershell)$/i.test(tool)) return;
    verdict = analyze(commandFromPayload(payload), { projectRules: loadProjectRules(projectDir) });
  } catch (error) {
    verdict = { decision: ASK, reason: `The gate could not analyse this command (${error.message}).` };
  }
  if (!verdict) return;
  const reason = `[db-safety] ${verdict.reason} ${GUIDANCE}`;
  if (copilot) {
    const decision = verdict.decision === ASK && process.env.DB_SAFETY_ASK_AS_DENY === 'true' ? DENY : verdict.decision;
    process.stdout.write(`${JSON.stringify({ permissionDecision: decision, permissionDecisionReason: reason })}\n`);
  } else {
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: verdict.decision,
        permissionDecisionReason: reason,
      },
    }));
  }
}

const invokedDirectly = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (invokedDirectly) await main();

export const HOOK_PATH = fileURLToPath(import.meta.url);
