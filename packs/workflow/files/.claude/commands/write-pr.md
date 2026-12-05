---
description: Generate a pull request title and description from the current branch diff, with Closes #N, test evidence and the mandatory Operator actions section. Usage: /write-pr (no args — reads the diff)
---

Generate a pull request description for the current branch.

## Instructions

1. **Issue check:**
   ```bash
   git branch --show-current
   ```
   Extract the issue number from `<type>/<N>-<slug>`. No number → **stop**: "Create an issue with
   `/new-issue`, then move the work to `<type>/<N>-<slug>`." Run
   `gh issue view <N> --repo {{GITHUB_REPO}}` to confirm it exists; report its title and status.
2. **Review gate:** if this branch has not been reviewed yet (and you are not inside `/ship-issue`,
   which reviews on the PR), run `/code-review medium`. Any CRITICAL → **stop** and list them. HIGH
   or MEDIUM → continue, listing them under *Known findings* in the body.
3. **Context** (base = `origin/{{DEFAULT_BRANCH}}`, three-dot = only this branch's changes):
   ```bash
   git fetch origin --quiet
   git diff origin/{{DEFAULT_BRANCH}}...HEAD --stat
   git log origin/{{DEFAULT_BRANCH}}..HEAD --oneline
   git diff origin/{{DEFAULT_BRANCH}}...HEAD
   ```
4. **Change type:** feat / fix / docs / refactor / test / chore → the title is a conventional commit:
   `<type>: <imperative summary>`.
5. **Operator actions:** scan the diff for new keys in `.env.example` (→ set the variable in each
   environment), data migrations that change rows (→ verify after deploy), new seed/fixture scripts
   (→ run them), feature flags (→ turn on), and anything the issue calls a manual step. Each becomes a
   bullet; none → `None`.
6. **Build the body** from the template below into a file outside the working tree and output the
   title + body. Do not create the PR unless asked (`/ship-issue` creates it with
   `gh pr create --draft --body-file <file>`).

---

## Template

```markdown
## Summary
<1–2 sentences: what this PR does and why>

Closes #<N>
<!-- Sub-issues delivered as commits in this PR: - #<n> — <title> -->

## Changes
### <Area>
- `path/to/file` — <change and reason>

## Key decisions
- <decision — why this over the alternative> (link an ADR if one was written)

## Accepted design
<when the issue had a Design stage: link to the accepted mockup (hub area page entry, or the UI
designer's comment with its `Decision:` line) and any deviation with the owner note that approved
it — otherwise remove this section>

## Test evidence
- `make check` — <result>
- `make test` — <N passed / M failed / K skipped>
- `make e2e` — <result, or "no end-to-end suite configured">
- New/changed tests: `<path>` — <what they cover>
- CI: every check green on the PR head SHA (`gh pr checks`) — filled in before marking ready

## QA docs
<when the testing pack is installed: module doc sections + scenario IDs added/changed/removed —
otherwise "n/a"; if no scenario changed, say so explicitly>

## Operator actions
- None
<!-- or one copyable bullet per step, e.g.
- Every environment: set `FOO_URL` (see .env.example) before deploying
- After deploy: verify the backfill updated all rows (<how>) -->

## Known findings
<HIGH/MEDIUM review findings deliberately left, each with a reason or a follow-up issue — or remove>

## Checklist
- [ ] Branch is `<type>/<N>-<slug>`, one issue only
- [ ] `make check` and `make test` pass locally
- [ ] Tests cover every acceptance criterion
- [ ] `.env.example` and docs updated for any new configuration
- [ ] No secrets, credentials or personal data in the diff
- [ ] `## Operator actions` filled (or `None`)
```

## Rules
- `Closes #N`, never `References #N` — only `Closes` links the PR to the issue and closes it on merge.
- Keep the summary to 1–2 sentences; detail goes in *Changes*. Remove sections that do not apply
  (except *Operator actions* and *Test evidence*, which are always present).
- Report test results as they are — a skipped or unconfigured suite is written as such.
