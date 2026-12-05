## Database safety

- **Never run a destructive database command, and never override a data-loss refusal** —
  against *any* database, test and local ones included. That means no `--accept-data-loss` /
  `--force-reset`, no `migrate reset` / `db:drop` / `db:reset` / `flush` / `downgrade base`,
  no `dropdb`, no SQL `DROP` / `TRUNCATE`, no `FLUSHALL`. A refusal is the gate working, not
  an obstacle: stop and ask a human to run the command themselves.
- **Commands that can destroy data depending on the target** (a dev-mode migrate, a schema
  push, a migration rollback, SQL `UPDATE`/`DELETE`/`INSERT`/`ALTER` through a database client,
  running a `.sql` file) need the human's confirmation every time. Say which database the
  command points at before asking.
- A test database is synced only through the project's sanctioned path (`make test`), which
  must verify that its target really is a test database before touching it.
- **Enforced** for Claude Code by the PreToolUse hook `.claude/hooks/db-safety-guard.mjs` and
  for Copilot by `.github/hooks/db-safety/guard-tool.sh` (same rules). Project-specific
  commands go in `.claude/db-safety.json` (`{"deny": [regex…], "ask": [regex…]}`). Programs
  that issue SQL themselves (`node -e`, `python -c`, ORM scripts) are not seen by the hook;
  this rule still applies to them. Test the gate with `make db-safety-test`.
- **Schema changes are expand → migrate → contract**, each phase its own PR: add nullable,
  backfill, switch code, then constrain or drop one release later. Never rename a column in one
  step, never `SET NOT NULL` without a preceding backfill, never use a sentinel default
  (`0`, `''`) — use `NULL` or a real business value.
- **Never rename or edit a migration after it has been applied anywhere** — migration tools
  track them by name; add a new migration instead.
- Every PR that adds a migration completes the review checklist in
  `docs/development/MIGRATION_SAFETY.md`.
