## Workflow — issue lifecycle, branches, PRs (workflow pack)

Full explanation with a diagram and a worked example: `docs/workflow/LIFECYCLE.md`.

### Issue lifecycle

```
Backlog → Refinement → Arch Review → QA Scenarios → Ready for Dev → In Progress → QA in Progress → Manual QA → Done
```

- **Agents move an issue up to `Manual QA` only. Only a human sets `Done`.**
- Each stage has an owner: Refinement = business analyst + product owner, Arch Review = solutions
  architect, QA Scenarios / QA in Progress = QA engineer when the testing pack is installed
  (otherwise the developer writes the scenarios and the reviewer verifies them), Ready for Dev →
  QA in Progress = developer, Manual QA = a human verifying the merged change.
- Move the card with `make board-status issue=<N> status="<Status>"` — statuses are resolved **by
  name** at run time; never write a project, field or option ID into a file.
- Stages of one issue run **one at a time**: each reads the previous stage's comment.

### Lanes — chosen at triage, recorded in the issue body

`/new-issue` writes a `## Triage Assessment` section: understanding of the request (root cause or
best hypothesis for a bug), affected area, lane, and the justification against the criteria below.
**Full lifecycle is the default**; a lighter lane must be justified, never assumed.

| Lane | Starts at | When (all must hold) |
|---|---|---|
| **Full** (default) | `Refinement` | Any feature (new functionality), data-model or migration change, `security` / `breaking-change` flag, size L/XL, more than one module, or unclear scope |
| **Fast-track** | `QA Scenarios` | Small bug fix or UI adjustment, cause/change already clear, one module, size S/M, no data-model/migration, no security surface |
| **Express** | `Ready for Dev` | Nothing that changes the running app: docs, CI/tooling config, agent commands. Refused for anything touching the data model, migrations, auth, an API contract or UI behaviour |

QA stages are skipped only in the express lane (nothing to test). **Escape valve:** any agent may
bounce a fast-track/express issue back to the full lifecycle — post an agent-format comment saying
why and move it to `Refinement`.

### Agent comment format (every stage comment on an issue)

```markdown
## 🏷️ <Role> — <Stage>
<content>
---
**Status:** Moving to → `<Next Status>`
```

### Working on an issue

- `gh issue view <N> --repo {{GITHUB_REPO}} --comments` — read the body, the triage lane and every
  stage comment; confirm the status is `Ready for Dev` (or the lane allows starting) first.
- **One issue = one worktree:** `make worktree name=<N>-<slug> [type=fix]` creates
  `../{{PROJECT_SLUG}}-<N>-<slug>` on `<type>/<N>-<slug>` from fresh `origin/{{DEFAULT_BRANCH}}`.
  Sub-issues are commits on the parent's branch, never separate PRs.
- Temporary files (review JSON, PR bodies, summaries) go outside the worktree.

### Pull requests

- Body says `Closes #<N>` (never `References #N` — only `Closes` links the issue and closes it on merge).
- Open as a **draft**; mark ready (`gh pr ready`) only when review threads are answered and CI is green.
- `## Operator actions` is mandatory: every step a deploy does not do by itself (env var, seed run,
  data check, manual decision) — or `None`. Steps not written down at merge time get lost at release time.
- Every review thread gets a reply: the fixing commit SHA, or the concrete reason it is a non-issue.
- **Merge-ready** = every CI check on the **PR head SHA** is green (`gh pr checks <PR>`). If the
  project has no CI, the output of `make check && make test && make e2e` run at the head SHA is
  quoted in the PR instead. A green run on an older commit is not evidence.
- Squash-merge; never bypass branch protection (`--admin`). Never push to a branch after it merged.

### After a merge — keep the board and the disk honest

`Closes #N` closes the issue but does **not** move its card, and merged worktrees pile up. Run:

- `make board-sync-apply` — closed-as-completed issues whose card is not `Manual QA`/`Done` move to
  `Manual QA`; never `Done`; closed-as-not-planned issues are only reported (a human decides).
- `make worktree-sync-apply` — removes sibling worktrees whose newest PR is **MERGED**, whose tree is
  clean and whose HEAD equals the merged PR head. Merge state comes from `gh pr list --head <branch>
  --state all`, never `git branch -d` / `--is-ancestor` (squash merges make those lie).
- `make cleanup` / `make cleanup-apply` run every housekeeping step (dry run / apply).
- **Parent/epic cards follow their children:** an open issue listing children (GitHub sub-issues or
  `- [ ] #N` task-list lines) moves to `Manual QA` once every child is closed as completed or already
  at `Manual QA`/`Done`; it waits otherwise ("waiting on #N"). A label or title never makes a parent.

### GitHub API etiquette

- `git` for repo operations, `gh` CLI / `gh api` (REST, or one targeted GraphQL query) for GitHub —
  never GitHub MCP tools; use `--body-file` for every comment, review and PR body.
- At most **4 agents in parallel** when any touch GitHub; lifecycle stages of one issue are sequential.
- Bulk work: read all issues with one `gh issue list --json …` call, then process sequentially.
- Prefer a per-issue GraphQL query over listing a whole board.

### Commands (`.claude/commands/`) and agents (`.claude/agents/`)

| Command | Does |
|---|---|
| `/new-issue <title> — <type> — <description>` | Triage + create the issue, labels, board card at the lane's start status |
| `/ship-issue <N> [--stop-before-ci] [--stop-before-merge]` | One issue end to end: lifecycle → worktree → PR → review → green CI → merge → cleanup |
| `/code-review [--comment] [--fix] [low\|medium\|high\|max]` | Review the branch diff (CRITICAL/HIGH/MEDIUM/LOW); `--comment` posts one PR review |
| `/security-review [scope]` | Security-focused review of the diff |
| `/write-pr` | PR title + body from the diff, with `Closes #N` and `## Operator actions` |
| `/dev-summary <N> — <what> — <PR>` | Post the dev summary on the issue, move the card |
| `/sprint-plan <sprint\|next> — <capacity>` | Prioritised sprint plan from the roadmap and backlog |
| `/new-command <name> — <purpose> — <behaviours>` | Add a project command in the same format |

Agents: **business-analyst** (Refinement spec), **product-owner** (Refinement stories, priority,
`docs/planning/ROADMAP.md`), **solutions-architect** (Arch Review, ADRs in
`docs/architecture/ADR-NNN-<slug>.md`), **developer** (implementation + tests). Stack packs may add
specialised developers.
