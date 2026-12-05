---
description: Drive one GitHub issue end to end — lifecycle refinement → dev in a worktree → draft PR → code review posted on the PR → every finding addressed → all CI checks green on the PR head SHA → squash-merge → pull the default branch → board + worktree cleanup. Usage: /ship-issue <issue number> [--stop-before-ci] [--stop-before-merge]
---

Ship issue #$ARGUMENTS from its current status all the way to merged-and-cleaned-up.

Invoking this command **is** the user's authorisation to push, open the PR and merge it once every
gate below is green. It is **not** authorisation to skip a gate, override a guard, or make an
owner/operator decision. `--stop-before-ci` stops after Phase 4 (PR open, reviewed, every thread
answered) — the front half of **Batch mode**. `--stop-before-merge` stops after Phase 5.

`<scratch>` below is a temporary directory **outside** the worktree (e.g. `mktemp -d`); review JSON,
replies, the PR body and the dev summary go there so the worktree stays clean.

## Instructions

Run the phases **in order**. Phase 0 works out where the issue is, so a re-run resumes where the last
one stopped. Advance between lifecycle stages without asking — stop only at the **Stop conditions**.

### Phase 0 — Preflight and resume point
1. `gh issue view <N> --repo {{GITHUB_REPO}} --comments` — read the body, `## Triage Assessment`
   (lane) and **every** stage comment.
2. Refuse if the issue is closed (unless its PR is merged — then go to Phase 7) or is an epic.
   Sub-issues ship as commits on the parent's branch, never as separate runs.
3. Current card status: `make board-status issue=<N>` (one per-issue query; never list the whole board).
4. Existing work: `git worktree list | grep "{{PROJECT_SLUG}}-<N>-"`, `git branch -a --list "*/<N>-*"`,
   then `gh pr list --repo {{GITHUB_REPO}} --head <branch> --state all --json number,state,headRefOid,isDraft`.
5. Pick the resume point:

| Found | Resume at |
|---|---|
| PR `MERGED` | Phase 7 |
| PR `CLOSED` (unmerged) | **Stop** — ask the user |
| PR `OPEN` | Phase 4 (a re-run after `--stop-before-ci` lands here: step 1 finds the posted review, step 3 finds no unanswered threads, so it falls through to Phase 5). Reuse the worktree; if it is missing, `git worktree add ../{{PROJECT_SLUG}}-<N>-<slug> <branch>` and run `scripts/kit/worktree-post-create.sh` if the project has one |
| Branch/worktree but no PR | Phase 2 step 4 (verify, then continue) — never create a second worktree |
| Nothing, status ≥ `Ready for Dev` (or express lane) | Phase 2 |
| Nothing, status `Design` | Phase 1, Design row — pick recorded → move on; else proposal posted → **stop** (waiting on the owner); else run the UI designer |
| Nothing, earlier status | Phase 1 |

### Phase 1 — Lifecycle refinement (skip stages the lane/status has passed)
Run **one agent at a time** (never in parallel — rate limits and each stage reads the last). Each
agent posts its agent-format comment and moves the card.

| Current status | Lane | Run next |
|---|---|---|
| Backlog / Refinement | full | **business-analyst** → **product-owner** → card to `Design` if the issue has `needs-design`, else `Arch Review` |
| Design | full / fast-track (`needs-design`) | Owner's pick already recorded (`/hub decide` on the area page, or a `Decision:` line in the `## 🏷️ UI Designer — Design` comment that is not `pending`) → `make board-status issue=<N> status="Arch Review" decided=1` (full) or `status="QA Scenarios" decided=1` (fast-track). The owner replied with a pick that is not recorded yet → **ui-designer** records it (its step 4), then move as above. Proposal posted, no pick → **stop: Design waiting on owner pick**. No proposal yet → **ui-designer** (2–3 options full, one mockup fast-track) → **stop: Design waiting on owner pick** |
| Arch Review | full | **solutions-architect** (checks the design against the accepted mockup, if any) → `QA Scenarios` |
| QA Scenarios | full / fast-track | **QA engineer** when the testing pack is installed (scenarios + QA module doc); otherwise the **developer** writes the test scenarios as an issue comment (Given/When/Then, one per acceptance criterion and edge case, plus the accepted mockup's states when there is one) → `Ready for Dev` |

Express skips this phase. If an agent bounces the issue back to `Refinement`, follow it and rerun
from the top. Gate on the **comment** (stage completed, no unresolved blocker), not only on the column.
**Design is an owner gate:** never record a pick on the owner's behalf, never move the card out of
`Design` without one; a re-run of `/ship-issue <N>` after the owner picks continues from here.

### Phase 2 — Implement
1. `make worktree name=<N>-<slug> [type=fix|chore|docs|refactor]`; confirm the worktree base equals
   `git rev-parse origin/{{DEFAULT_BRANCH}}` (local `{{DEFAULT_BRANCH}}` may be stale).
2. `make board-status issue=<N> status="In Progress"`.
3. Dispatch **one** `developer` agent (or the stack pack's specialised developer; if the change spans
   layers, one after the other in the same worktree). Give it the issue number, the worktree path, a
   summary of every refinement/architecture/QA comment, the scenarios to cover and — when the issue
   had a Design stage — the **accepted mockup** (its link and `Decision:` line, or the hub area page's
   Accepted entry), stating that it is part of the spec and any deviation needs an owner note on the
   issue. End the prompt with:
   > Implement with unit + integration tests covering every scenario; when the testing pack is
   > installed, write/extend the end-to-end spec and update the QA module doc. List any operator step.
   > Run `make check` and `make test`. Commit with conventional messages. **Do not push, do not open
   > the PR, do not run /code-review — return the commits and the test results.** Never kill another
   > session's processes. Never override a tool's data-loss refusal.
4. Verify the work yourself: `git log origin/{{DEFAULT_BRANCH}}..HEAD`, `make check`, `make test`,
   `grep -rn '^<<<<<<<' .` before any `git add`. Fix, or resume the agent with explicit numbered
   steps, until green. Dev agents often stop early — never take "done" on trust.
5. **Run every new or changed end-to-end test locally** (`make e2e`, narrowed if the project supports
   it) before opening the PR — CI must not be the first execution of an agent-written spec. A test
   that is skipped, has no assertions, or passes only because the behaviour is mocked away is **not** green.

### Phase 3 — Open the PR (draft)
1. `git branch --show-current` (never `{{DEFAULT_BRANCH}}`). `git fetch origin`; if
   `origin/{{DEFAULT_BRANCH}}` moved past the branch base, **merge** it into the branch (never rebase
   after the first push).
2. `git push -u origin HEAD`, then `/write-pr` → `<scratch>/pr.md`, then
   `gh pr create --draft --repo {{GITHUB_REPO}} --title "<conventional title>" --body-file <scratch>/pr.md`
   (body has `Closes #<N>` and `## Operator actions`). No pre-push review: the one review runs in
   Phase 4, on the PR, so the same diff is never reviewed twice.
3. `make board-status issue=<N> status="QA in Progress"`.

### Phase 4 — Review on the PR, then address it
1. Skip to step 3 if this flow already posted a review for the current round
   (`gh api repos/{{GITHUB_REPO}}/pulls/<PR>/reviews` — body starts `## /ship-issue review`).
2. Run `/code-review --comment high` (round k+1: `/code-review --comment --since <SHA reviewed in round k> high`).
   **Round 1 reviews the whole branch** (`origin/{{DEFAULT_BRANCH}}...HEAD`).
   **Round k+1 reviews only the delta** — `git diff <SHA reviewed in round k>..HEAD` plus the files
   its fix commits touched — and checks that each round-k finding is actually fixed; it never
   re-reads the unchanged rest of the branch. It posts **one** review:
   ```bash
   # <scratch>/review.json:
   # {"commit_id":"<HEAD_SHA>","event":"COMMENT","body":"## /ship-issue review — round <k>\n<summary + findings on lines outside the diff>",
   #  "comments":[{"path":"<file>","line":<n>,"side":"RIGHT","body":"**<SEVERITY>** <finding + fix>"}]}
   gh api repos/{{GITHUB_REPO}}/pulls/<PR>/reviews --method POST --input <scratch>/review.json
   ```
   Only lines inside the diff may carry inline comments (others make the call fail with 422) — put the rest in `body`.
   When the issue had a Design stage, the review checks the UI against the **accepted mockup**
   (layout, states, breakpoints, accessibility); a deviation without an owner note is a HIGH finding.
3. Collect every unresolved thread, including human and bot ones:
   ```bash
   gh api graphql -f query='query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){pullRequest(number:$n){
     reviewThreads(first:100){nodes{isResolved comments(first:1){nodes{databaseId}} last:comments(last:1){nodes{author{login} body}}}}}}}' \
     -f o={{GITHUB_OWNER}} -f r={{GITHUB_REPO_NAME}} -F n=<PR>
   ```
   Skip resolved threads and threads whose last comment is already this flow's reply.
4. Address **every** finding: fix it (new commit, pushed), then reply on its thread using the
   thread's **first** comment id —
   `gh api repos/{{GITHUB_REPO}}/pulls/<PR>/comments/<id>/replies --method POST -F body=@<scratch>/reply.md` —
   with the fixing commit SHA, or the concrete reason it is a non-issue. No thread is left without a reply.
5. If anything was pushed, run step 2 again as a **delta** round. Done when a round has zero
   CRITICAL/HIGH and every thread is answered; max 3 rounds, then stop and report.
   With `--stop-before-ci`, stop here and report (a later `/ship-issue <N>` resumes at Phase 5).

### Phase 5 — CI green on the PR head SHA
1. `HEAD_SHA=$(gh pr view <PR> --repo {{GITHUB_REPO}} --json headRefOid -q .headRefOid)` — must equal local `HEAD`.
2. Wait for the checks **in the background**, not with a foreground poll:
   `gh pr checks <PR> --repo {{GITHUB_REPO}} --watch` (Batch mode spends the wait on other issues).
   `gh pr checks` reports the checks of the PR's **current head**; re-confirm the head did not move.
3. **Merge-ready** only when every check is `pass` (or `skipping` for a documented reason) on
   `HEAD_SHA`. A pending, cancelled or failed check is not green.
   **No CI configured** (no `.github/workflows/`, and `gh pr checks` reports no checks): run
   `make check && make test && make e2e` in the worktree at `HEAD_SHA` and post the summary lines
   (commands, pass/fail counts, `HEAD_SHA`) as a PR comment — that comment is the evidence. If
   `E2E_CMD` is not set, say "no end-to-end suite configured" — never claim it passed.
4. On red: read the failing job's log (`gh run view <run-id> --repo {{GITHUB_REPO}} --log-failed`),
   compare against the latest `{{DEFAULT_BRANCH}}` run of the same check (pre-existing failure vs.
   regression), fix, push, return to Phase 4 step 5. Retry a suspected flake at most once
   (`gh run rerun <run-id> --failed`) and say so in the report. A check that could not *start*
   (billing, runner outage) is not a code failure — report it; do not merge on it.
5. `gh pr ready <PR> --repo {{GITHUB_REPO}}` (leave draft).
6. Draft the dev summary from `/dev-summary`'s template into `<scratch>/dev-summary.md` (CI evidence
   = check names + `HEAD_SHA`, tests, QA docs when the testing pack is installed, operator actions).
   It is posted in Phase 7, after the merge. With `--stop-before-merge`, post nothing and stop.

### Phase 6 — Merge
1. Re-confirm: `gh pr view <PR> --repo {{GITHUB_REPO}} --json state,isDraft,mergeable,mergeStateStatus,headRefOid,reviewDecision`
   — open, not draft, head SHA unchanged since the green checks, not `CHANGES_REQUESTED`, no new
   unanswered review comments. `mergeable` is often `UNKNOWN` right after a push — re-query until known.
2. `git fetch origin`. Re-run CI only if `mergeable == CONFLICTING` / `mergeStateStatus == DIRTY`,
   **or** `origin/{{DEFAULT_BRANCH}}` gained commits since the green run that touch the same
   **non-prose** files as this PR:
   `comm -12 <(git diff --name-only origin/{{DEFAULT_BRANCH}}...HEAD | sort) <(git diff --name-only <base of green run> origin/{{DEFAULT_BRANCH}} | sort) | grep -vE '\.md$'`
   — non-empty means: merge `origin/{{DEFAULT_BRANCH}}` into the branch, push, back to Phase 5.
   Overlap only on prose does not invalidate the green run. Max 2 such cycles, then stop and report.
3. `gh pr merge <PR> --repo {{GITHUB_REPO}} --squash --subject "<conventional title> (#<PR>)"`.
   Never `--admin`; never bypass branch protection.
4. Confirm `state == MERGED`. Never push to the branch after this — it is dead.

### Phase 7 — Sync and clean up (from the main checkout, not the worktree)
1. `cd` to the main checkout; `git checkout {{DEFAULT_BRANCH}} && git pull --ff-only origin {{DEFAULT_BRANCH}}`
   (if it diverged, report — never reset it).
2. Post the dev summary unless the issue already has one for this PR (a re-run must not post twice):
   `gh issue comment <N> --repo {{GITHUB_REPO}} --body-file <scratch>/dev-summary.md`. If the draft is
   gone (new session), rebuild it from the merged PR, its checks and the diff.
3. `make board-sync-apply` — moves this issue's card (and any other closed one) to `Manual QA`; never
   `Done`. **In Batch mode: once per wave, after its last merge.**
4. `make worktree-sync` (dry run) → confirm this worktree is listed as removable →
   `make worktree-sync-apply`. If it is reported dirty or unpushed, stop and report — never
   force-remove. **In Batch mode: once per wave.**
5. **Hub** (when the hub pack is installed): if the issue had a design entry, or the change alters
   what a hub page shows, run `/hub ship <area> — <title> — #<PR>` (Accepted → Implemented, matching
   what was built). Skip silently otherwise.
6. Report (do not do) any follow-up: operator steps from `## Operator actions`, follow-up issues.

---

## Batch mode (an orchestrator drives several `/ship-issue` runs)

The **orchestrator** agent (`.claude/agents/orchestrator.md`) runs this loop.
One run still ships one issue. Merges must land one at a time because each can invalidate the next
PR's green run, so the orchestrator runs a **two-stage pipeline**:

| Stage | Phases | Concurrency | Why |
|---|---|---|---|
| **Front half** | 0–4 via `/ship-issue <N> --stop-before-ci` | **≤ 2 issues at a time**, on disjoint modules, refilled as each finishes | 4-agent cap on GitHub; local test resources are shared |
| **Back half** | 5–7 via `/ship-issue <N>` (resumes at Phase 5) | CI runs per PR as soon as its head is ready; **merges: exactly 1 PR at a time** | the merge is the serial step |

- Keep a **wave table** (issue, stage, PR, head SHA, CI result) in a notes file outside the repo and
  update it as runs finish — a later session resumes from it and never re-runs merged issues.
- Front-half runs verify with the affected tests; never run two full suites that share a local
  database or port at once.
- **Merge order:** disjoint PRs first; PRs overlapping on non-prose files go consecutively, expecting
  one CI re-run each (Phase 6 step 2).
- CI waits are background tasks; meanwhile the orchestrator dispatches front-half work.
- `make board-sync-apply` and `make worktree-sync-apply` (or `make cleanup-apply`) run once after
  the wave's last merge; dev summaries are still posted per issue.

---

## Stop conditions (stop, report, wait for the user)
- **Design waiting on owner pick:** the issue is in `Design` with a proposal and no recorded pick.
  Report the options and the recommendation; a later `/ship-issue <N>` resumes once the owner picks.
- A lifecycle agent records an **owner decision needed** (scope, pricing, product sign-off, an ADR
  choice it cannot make), or the solutions architect marks the design as needing revision twice.
- The issue needs a **new third-party provider**, or an operator action that must happen **before**
  merge (secret, env var, DNS, external account).
- A guard, hook or tool **refuses** (pre-push hook, data-loss prompt, branch protection) — never override.
- CI red twice on the same check after a fix, or CI cannot start.
- 3 review rounds without convergence, a human `CHANGES_REQUESTED` you disagree with, or a
  closed-unmerged PR.
- `--stop-before-ci` (after Phase 4) or `--stop-before-merge` (after Phase 5).

## Final report
```markdown
## /ship-issue #<N> — <title>
| Phase | Result |
|---|---|
| Lifecycle | <stages run, agents, final status> |
| Design | <accepted option + link, "waiting on owner pick", or "n/a (no needs-design)"> |
| Branch / worktree | `<branch>` · `../{{PROJECT_SLUG}}-<N>-<slug>` (removed: yes/no) |
| PR | #<PR> — <merged at SHA / open> |
| Review | <rounds>, <findings fixed>/<findings answered> |
| CI evidence | <N checks green on <sha7>> — or "no CI: local make check/test/e2e at <sha7>, comment <link>" |
| QA docs | <module doc sections + scenario IDs (testing pack), or "n/a"> |
| Board | <final status> |
| Pending | <stop reason / owner decisions / operator steps> |
```

## Rules
- One issue per run; one worktree, one branch, one PR. At most 4 concurrent agents; lifecycle stages
  strictly sequential within an issue. Across issues follow **Batch mode**.
- `gh` / `git` CLI only — never GitHub MCP tools. `--body-file` / `--input` for every comment,
  review and PR body.
- Never merge without every CI check green on the exact PR head SHA (or, with no CI, the local
  evidence comment at that SHA); never `--admin`; never move a card to `Done`, and never out of
  `Design` before the owner's pick is recorded.
- Never cancel or re-run CI runs you did not start, and never kill another session's processes.
- Verify agent work yourself; resume stalled agents with explicit numbered steps.
- Report faithfully: a skipped phase, a flake retry, or a pre-existing red check is stated in the report.
