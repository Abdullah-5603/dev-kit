// Tests for the db-safety guard (dev-kit db-safety pack). Run: make db-safety-test
// Pins the deny / ask / allow decisions of .claude/hooks/db-safety-guard.mjs, its hook
// output contract, the project extension file, and the Copilot twin.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const HOOK = path.join(root, '.claude', 'hooks', 'db-safety-guard.mjs');
const COPILOT = path.join(root, '.github', 'hooks', 'db-safety', 'guard-tool.sh');
const { analyze, loadProjectRules } = await import(HOOK);

const decisionOf = (command, options) => analyze(command, options)?.decision ?? 'allow';

const DENY = [
  'npx prisma db push --force-reset',
  'cd app && DATABASE_URL="postgres://u:p@localhost:5432/app_test" npx prisma db push --skip-generate --accept-data-loss 2>&1 | tail -3',
  'node_modules/.bin/prisma db push --accept-data-loss',
  'cd x && npx prisma migrate reset --force',
  'bash -c "npx prisma migrate reset"',
  'dropdb app_test',
  'sudo -u postgres dropdb app',
  '/usr/bin/dropdb app',
  'psql -d app -c "DROP TABLE users;"',
  'psql -d app -c "truncate events"',
  'echo "DROP DATABASE app" | psql -d postgres',
  "psql -d app <<'SQL'\nTRUNCATE users;\nSQL",
  'mysql -u root -e "DROP SCHEMA app"',
  'sqlite3 dev.db "drop table users"',
  'docker compose exec db psql -U app -c "DROP TABLE users"',
  'mongosh app --eval "db.dropDatabase()"',
  'bin/rails db:drop',
  'bundle exec rails db:reset',
  'RAILS_ENV=test rails db:schema:load',
  'rake db:drop',
  'python manage.py flush --noinput',
  'python3 manage.py reset_db',
  'alembic downgrade base',
  'npx knex migrate:rollback --all',
  'npx sequelize db:drop',
  'npx typeorm schema:drop -d src/data-source.ts',
  'npx drizzle-kit drop',
  'supabase db reset',
  'redis-cli FLUSHALL',
  'redis-cli -n 2 flushdb',
];

const ASK = [
  'npx prisma migrate dev --name add_x',
  'DATABASE_URL=x npx prisma db push --skip-generate',
  'npx prisma db execute --stdin',
  'alembic downgrade -1',
  'psql -h localhost -d app -c "update users set name=1 where id=2"',
  'psql -d app -c "DELETE FROM users WHERE id=1"',
  'mysql app -e "ALTER TABLE users ADD COLUMN x int"',
  'psql -d app -f fix.sql',
  'mysql app < fix.sql',
  'cat fix.sql | psql -d app',
  'npx knex migrate:rollback',
  'rails db:rollback STEP=2',
  'mongosh app --eval "db.users.deleteMany({})"',
];

const ALLOW = [
  'git commit -m "fix: never run prisma db push --accept-data-loss or DROP TABLE"',
  "git commit -F - <<'EOF'\nprisma migrate reset and TRUNCATE are banned\nEOF",
  'gh issue comment 1 --body "dropdb and rails db:drop are denied"',
  'grep -rn "DROP TABLE" migrations | head',
  "cat <<'EOF' > notes.md\nDROP TABLE users;\nEOF",
  'echo "redis-cli FLUSHALL"',
  'make test',
  'npx prisma generate',
  'npx prisma migrate deploy',
  'alembic upgrade head',
  'rails db:migrate',
  'psql -d app -tAc "select count(*) from users"',
  'redis-cli GET key',
  'ls 2>&1 | head',
];

describe('db-safety guard decisions', () => {
  for (const command of DENY) test(`denies: ${command}`, () => assert.equal(decisionOf(command), 'deny'));
  for (const command of ASK) test(`asks: ${command}`, () => assert.equal(decisionOf(command), 'ask'));
  for (const command of ALLOW) test(`allows: ${command}`, () => assert.equal(decisionOf(command), 'allow'));

  test('the worst segment wins in a chain', () => {
    assert.equal(decisionOf('npx prisma migrate dev && dropdb app'), 'deny');
    assert.equal(decisionOf('make test; npx prisma db push'), 'ask');
  });
});

describe('project extension file (.claude/db-safety.json)', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'db-safety-'));
  fs.mkdirSync(path.join(tmp, '.claude'));
  fs.writeFileSync(path.join(tmp, '.claude', 'db-safety.json'),
    JSON.stringify({ deny: ['\\bwipe-tenant\\b', '^RESET_ALL=true\\b'], ask: ['\\bdata-fix\\s+run\\b'] }));
  const projectRules = loadProjectRules(tmp);

  test('adds deny rules, env assignments included', () => {
    assert.equal(decisionOf('./bin/wipe-tenant acme', { projectRules }), 'deny');
    assert.equal(decisionOf('RESET_ALL=true make seed', { projectRules }), 'deny');
  });
  test('adds ask rules', () => assert.equal(decisionOf('npm run data-fix run 42', { projectRules }), 'ask'));
  test('still ignores data commands', () => assert.equal(decisionOf('git commit -m "wipe-tenant"', { projectRules }), 'allow'));
  test('no file → no extra rules', () => assert.deepEqual(loadProjectRules(os.tmpdir() + '/does-not-exist'), []));
  test('an invalid regex makes the hook ask (fail closed)', () => {
    fs.writeFileSync(path.join(tmp, '.claude', 'db-safety.json'), JSON.stringify({ deny: ['(unclosed'] }));
    const out = execFileSync('node', [HOOK], {
      input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'ls' } }),
      encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: tmp },
    });
    assert.equal(JSON.parse(out).hookSpecificOutput.permissionDecision, 'ask');
    fs.rmSync(tmp, { recursive: true, force: true });
  });
});

describe('Claude Code hook contract', () => {
  const run = (input) => execFileSync('node', [HOOK], {
    input, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: os.tmpdir() },
  });

  test('emits a PreToolUse deny payload with guidance', () => {
    const payload = JSON.parse(run(JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'dropdb x' } })));
    assert.equal(payload.hookSpecificOutput.hookEventName, 'PreToolUse');
    assert.equal(payload.hookSpecificOutput.permissionDecision, 'deny');
    assert.match(payload.hookSpecificOutput.permissionDecisionReason, /make test/);
  });
  test('emits nothing for a safe command', () => {
    assert.equal(run(JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'npx prisma generate' } })), '');
  });
  test('asks when the input cannot be read', () => {
    assert.equal(JSON.parse(run('not json')).hookSpecificOutput.permissionDecision, 'ask');
  });
});

describe('Copilot twin (.github/hooks/db-safety/guard-tool.sh)', () => {
  const copilot = (command, env = {}) => {
    const out = execFileSync('bash', [COPILOT], {
      input: JSON.stringify({ toolName: 'bash', toolArgs: JSON.stringify({ command }) }),
      encoding: 'utf8', env: { ...process.env, ...env },
    });
    return out.trim() ? JSON.parse(out).permissionDecision : 'allow';
  };

  test('makes the same decisions as the Claude hook', () => {
    for (const command of [DENY[1], ASK[0], ALLOW[0]]) assert.equal(copilot(command), decisionOf(command), command);
  });
  test('DB_SAFETY_ASK_AS_DENY turns ask into deny', () => {
    assert.equal(copilot('npx prisma migrate dev', { DB_SAFETY_ASK_AS_DENY: 'true' }), 'deny');
  });
  test('fails closed without node on PATH', () => {
    const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'no-node-'));
    for (const tool of ['bash', 'cat', 'grep', 'dirname', 'printf']) {
      const resolved = execFileSync('bash', ['-c', `type -P ${tool} || true`], { encoding: 'utf8' }).trim();
      if (resolved) fs.symlinkSync(resolved, path.join(bin, tool));
    }
    const out = execFileSync(path.join(bin, 'bash'), [COPILOT], {
      input: JSON.stringify({ toolName: 'bash', toolArgs: { command: 'npx prisma migrate reset' } }),
      encoding: 'utf8', env: { PATH: bin },
    });
    fs.rmSync(bin, { recursive: true, force: true });
    assert.equal(JSON.parse(out).permissionDecision, 'deny');
  });
});
