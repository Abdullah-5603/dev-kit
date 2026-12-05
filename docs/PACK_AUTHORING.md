# Writing a pack

A pack is one folder under `packs/`. `kit init` / `kit add` copy it into a project; `kit update`
refreshes it later without losing the project's own edits.

```
packs/<name>/
  pack.json          required — name, description, requires, seedOnly
  instructions.md    optional — the pack's section of CLAUDE.md / copilot-instructions.md / AGENTS.md
  settings.json      optional — fragment merged into the project's .claude/settings.json (placeholders rendered)
  files/             optional — copied to the project root, path for path
```

## pack.json

```json
{
  "name": "testing",
  "description": "One line shown by `kit list`",
  "requires": ["workflow"],
  "seedOnly": ["docs/testing/qa-module-registry.json"]
}
```

- `requires` — packs installed first. `core` is always installed.
- `seedOnly` — files the **project owns** after the first install (a roadmap, a registry, the
  Makefile). `kit update` never touches them. Every other file is kit-owned: `kit update`
  replaces it if the project has not changed it, and writes `<file>.kit-new` if it has.

## Placeholders

Text files are rendered on copy. Use only these variables (from the project's `.kit/kit.json`):

| Placeholder | Example |
|---|---|
| `{{PROJECT_NAME}}` | `Acme Budget` |
| `{{PROJECT_SLUG}}` | `acme-budget` (worktree dirs: `../{{PROJECT_SLUG}}-<issue>-<slug>`) |
| `{{GITHUB_REPO}}` | `acme/budget` — use in every `gh … --repo` and `gh api repos/…` |
| `{{GITHUB_OWNER}}` / `{{GITHUB_REPO_NAME}}` | `acme` / `budget` |
| `{{DEFAULT_BRANCH}}` | `main` |
| `{{BOARD_NUMBER}}` | GitHub Project number; may be empty — scripts read `.kit/kit.json` at run time instead |
| `{{KIT_VERSION}}` | `0.1.0` |
| `{{HUB_TARGET}}` / `{{HUB_ARTIFACT_SLUG}}` | `pages` (`pages`·`artifact`·`both`·`none`, set by `kit init --hub`) / `""` until the hub pack's first artifact publish — hub pack only |

A file that must contain a literal `{{X}}` for some other templating system cannot be
shipped — `kit doctor` and the kit's tests flag unrendered placeholders.

## The contract between packs

Packs never call stack-specific commands. They rely on:

- **`make check` / `make test` / `make e2e`** — set per project via `CHECK_CMD`, `TEST_CMD`,
  `E2E_CMD` (core `Makefile`, or a stack pack's `make/stack.mk`).
- **`make/<pack>.mk`** — a pack's own make targets. The core `Makefile` includes `make/*.mk`.
  Every target has a `## description` so `make help` lists it. Name targets so they cannot
  collide with another pack's.
- **`.kit/kit.json`** — run-time config (`.vars.GITHUB_REPO`, `.vars.BOARD_NUMBER`, …). Read it
  with `jq`; never hardcode a project ID.
- **Board statuses are resolved by name at run time** (`scripts/kit/workflow-board.sh`, workflow pack).
  No project node IDs, field IDs or option IDs are ever written into a file.
- **Git hooks** — add executable scripts to `.githooks/pre-commit.d/` or `.githooks/pre-push.d/`;
  never replace the core hooks.
- **Scripts** go in `scripts/kit/<pack>-*.sh` (bash, `set -euo pipefail`, shellcheck-clean) or
  `scripts/kit/<pack>-*.mjs` (Node ≥ 18, standard library only — Node is always present because
  Claude Code needs it). No npm dependencies in kit tooling.
- **Claude Code surfaces** — commands in `.claude/commands/`, agents in `.claude/agents/`,
  skills in `.claude/skills/`, hooks in `.claude/hooks/`. Anything load-bearing in them must also
  be stated in the pack's `instructions.md` as prose, because Copilot and other agents cannot load
  a skill or a hook.

## Content rules (this repository is public)

- **Generic.** No product names, domains, people, emails, hostnames, IDs or incident numbers
  from any project. Explain a rule with one line of *why* instead of an incident story.
- **Stack-neutral** outside `stack-*` packs: say "the backend developer agent", "`make test`",
  "the migration tool" — not Jest, Prisma or Express.
- **Tool-neutral where it costs nothing:** a command file is a procedure any agent can follow.
- Keep `instructions.md` short — every line is read on every session of every project.
