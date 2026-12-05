## Extra team roles (agents pack)

| Agent | Use it for | Loads skill |
|---|---|---|
| **devops-engineer** | Deploys, CI engines, env vars and secrets, health checks, rollback, a new third-party provider | `devops` |
| **security-expert** | Threat models, auth/authz and secrets review, dependency risk; pairs with `/security-review`. Read-only — reports, never edits | — |
| **domain-specialist** | Writing or fact-checking content about the project's business domain (a template the project fills in) | `domain-content` |

- **Author once, under `.claude/`.** Every agent (`.claude/agents/`), skill (`.claude/skills/<name>/SKILL.md`)
  and path-scoped rule (`.claude/rules/`) is written there only; `make ai-sync` mirrors them for
  Copilot into `.github/agents/`, `.github/skills/` and `.github/instructions/`. Never edit those
  generated copies — the next sync overwrites them.
- Grow the team with `/new-agent` and `/new-skill`. Third-party skills are installed from source with
  `kit skills add <name>` (pinned commit), never copied in by hand.
- Load-bearing rules from a skill: anything deploy-critical (migrations run on deploy, health check
  after every deploy, no rollback past a migration, env var changes touch every place in one PR, no
  secrets in browser-bundled env vars) is binding even for tools that cannot load the `devops` skill.
