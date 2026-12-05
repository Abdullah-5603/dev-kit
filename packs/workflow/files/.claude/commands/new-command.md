---
description: Create a new slash command for this project. Usage: /new-command <command name> — <what it does> — <key behaviors or patterns>
---

Create a new slash command for {{PROJECT_NAME}} based on: $ARGUMENTS

## Instructions

1. **Parse:** command name (kebab-case), purpose, key behaviours.
2. **Check it does not exist:** `ls .claude/commands/` — extend an existing command rather than
   adding a near-duplicate. Files installed by dev-kit are replaced by `kit update`; a project
   command must use a name no pack uses.
3. **Write** `.claude/commands/<name>.md` in the format below.
4. **Mirror the rule, not the procedure:** if the command enforces something load-bearing (a gate, a
   forbidden action), add one line to the project section of `CLAUDE.md` and run
   `make instructions-sync` — tools that cannot load commands still read the instruction files.
5. **Try it** once and show the user the file and how to invoke it.

---

## Command file format

```markdown
---
description: One line: what it does. Usage: /<name> <argument hint>
---

<One sentence on what this run does for>: $ARGUMENTS

## Instructions
1. <step — a command to run, a file to read, a decision with its criteria>
2. <step>

---

## <Templates / output format>

## Rules
- <rule — and the one-line reason>
```

## Design principles
- **One recurring task** per command; no Swiss-army commands.
- **Self-contained:** everything needed to run without clarifying questions, or the exact questions to ask.
- **Tool-neutral:** plain steps any agent can follow; use `make` targets, not stack-specific commands.
- **`$ARGUMENTS`** when input is needed; otherwise gather context itself (e.g. read the diff).
- **Structured output:** give a template; structured output is easier to check.
- **Short:** every line costs tokens on every run.
- **GitHub etiquette:** `gh` CLI with `--repo {{GITHUB_REPO}}` and `--body-file`; never GitHub MCP tools.

## Existing commands (avoid duplication)

| Command | Purpose |
|---|---|
| `/new-issue` | Triage + create an issue |
| `/ship-issue` | One issue end to end |
| `/code-review` | Review the branch diff |
| `/security-review` | Security review of the diff |
| `/write-pr` | PR description |
| `/dev-summary` | Dev summary on the issue + card move |
| `/sprint-plan` | Sprint planning |
| `/new-command` | This command |

Other installed packs add their own — check `ls .claude/commands/`.
