# Issue lifecycle — how work moves in {{PROJECT_NAME}}

> Managed by dev-kit (workflow pack). The binding rules are in `CLAUDE.md`; this page explains them.

Every change starts as a GitHub issue and ends as a merged pull request that a human has verified.
In between, the issue's card moves across the project board. Each column has one owner, so it is
always clear who acts next — a person or an AI agent playing that role.

```mermaid
flowchart LR
    B[Backlog] --> R[Refinement]
    R --> A[Arch Review]
    A --> Q[QA Scenarios]
    Q --> D[Ready for Dev]
    D --> P[In Progress]
    P --> V[QA in Progress]
    V --> M[Manual QA]
    M --> X[Done]

    A -. needs revision .-> R
    Q -. scope bigger than triaged .-> R

    T{Triage}:::triage
    T -- full lifecycle --> R
    T -- fast-track --> Q
    T -- express --> D

    classDef triage fill:#fff4cc,stroke:#c9a400;
    classDef human fill:#e6f4ea,stroke:#2e7d32;
    class M,X human;
```

## Who does what

| Column | Owner | Leaves the column when |
|---|---|---|
| **Backlog** | anyone | `/new-issue` triages it into a lane |
| **Refinement** | business analyst + product owner | both have posted their stage comment (spec; stories, priority, scope) |
| **Arch Review** | solutions architect | the design is approved (→ QA Scenarios) or sent back (→ Refinement); ADR written if significant |
| **QA Scenarios** | QA engineer (testing pack) — otherwise the developer | every acceptance criterion and edge case has a scenario |
| **Ready for Dev** | — | a developer starts it in its own worktree |
| **In Progress** | developer | a draft PR is open with tests |
| **QA in Progress** | reviewer + CI (+ QA engineer) | review threads answered, every CI check green on the PR head SHA, PR merged |
| **Manual QA** | a human | the human has verified the merged change |
| **Done** | a human — **only a human** | — |

Agents move cards up to **Manual QA** only. `make board-sync-apply` moves merged (closed-as-completed)
issues there automatically, because `Closes #N` closes an issue but never moves its card.

## Lanes

Triage starts with an assessment — what is being asked, and for a bug the root cause or best
hypothesis — written into the issue under `## Triage Assessment`. The lane follows from it:

| Lane | Skips | Use when (all must hold) |
|---|---|---|
| **Full** (default) | nothing | any feature, data-model/migration change, security or breaking change, size L/XL, several modules, unclear scope |
| **Fast-track** | Refinement, Arch Review | small bug fix or UI tweak, cause clear, one module, size S/M, no data-model or security surface |
| **Express** | every agent stage and QA | nothing in the running app changes: docs, CI/tooling, agent commands |

**Escape valve:** if a fast-track or express issue turns out bigger than triaged, any agent posts a
comment explaining why and moves it back to `Refinement`.

## Gates

| Gate | Checked by |
|---|---|
| No work without an issue; branch `<type>/<issue>-<slug>` | pre-push hook (core pack) |
| No commits on `{{DEFAULT_BRANCH}}` | pre-commit hook (core pack) |
| Tests cover every acceptance criterion | `/code-review` (HIGH finding) |
| Every review thread answered | `/ship-issue` Phase 4 |
| Every CI check green on the **PR head SHA** — or, with no CI, `make check && make test && make e2e` quoted at that SHA | `/ship-issue` Phase 5 |
| `## Operator actions` filled (or `None`) | PR template, `/write-pr`, `/code-review` |
| Scenarios recorded in the QA module doc | testing pack, when installed |

## Comment format

Every stage leaves one comment on the issue, so the issue is the complete record:

```markdown
## 🏷️ Solutions Architect — Arch Review
<content>
---
**Status:** Moving to → `QA Scenarios`
```

## Worked example

1. **Triage.** `/new-issue Export tasks as CSV — feature — users want their task list in a spreadsheet`.
   It is a feature, so the lane is **full**; the card starts in `Refinement`.
2. **Refinement.** The business analyst comments with the spec (columns, date format, encoding, the
   empty-export edge case, acceptance criteria). The product owner adds the user story, priority and
   milestone, and puts "export as spreadsheet file" out of scope. Card → `Arch Review`.
3. **Arch Review.** The solutions architect approves with one required change: stream the file
   instead of building it in memory. No new dependency, so no ADR. Card → `QA Scenarios`.
4. **QA Scenarios.** Scenarios are written for each criterion: export with data, empty export,
   another user's data never included. Card → `Ready for Dev`.
5. **Development.** `make worktree name=42-csv-export` creates `../{{PROJECT_SLUG}}-42-csv-export` on
   `feature/42-csv-export`. The developer implements it with tests and opens a **draft** PR whose
   body says `Closes #42` and `## Operator actions: None`. Card → `In Progress`, then `QA in Progress`.
6. **Review and CI.** `/code-review --comment` posts one review; each finding is fixed (reply with the
   commit SHA) or answered with a reason. Once every check is green on the PR head SHA, the PR is
   marked ready and squash-merged.
7. **After merge.** `make board-sync-apply` moves #42 to `Manual QA`; `make worktree-sync-apply`
   removes the worktree. A human checks the export on a deployed build and sets `Done`.

`/ship-issue 42` runs steps 2–7 for you, stopping whenever a human decision is needed.

## Housekeeping

| Command | Does |
|---|---|
| `make board-setup` | creates the board (if none), sets the 9 statuses, creates the labels |
| `make board-status issue=42` / `… status="In Progress"` | shows / moves one card |
| `make board-sync` / `make board-sync-apply` | finds / fixes cards that lag behind closed issues; epics follow their children |
| `make worktree-sync` / `make worktree-sync-apply` | finds / removes worktrees whose PR merged |
| `make cleanup` / `make cleanup-apply` | all of the above, plus other packs' housekeeping |
