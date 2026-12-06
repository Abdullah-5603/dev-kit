# Issue lifecycle — how work moves in {{PROJECT_NAME}}

> Managed by dev-kit (workflow pack). The binding rules are in `CLAUDE.md`; this page explains them.

Every change starts as a GitHub issue and ends as a merged pull request that a human has verified.
In between, the issue's card moves across the project board. Each column has one owner, so it is
always clear who acts next — a person or an AI agent playing that role.

```mermaid
flowchart LR
    B[Backlog] --> R[Refinement]
    R -- needs-design --> G[Design<br/>owner picks a mockup]
    R -- no UI surface --> A[Arch Review]
    G -- full lifecycle --> A
    G -- fast-track --> Q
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
    T -- fast-track layout tweak --> G
    T -- express --> D

    classDef triage fill:#fff4cc,stroke:#c9a400;
    classDef human fill:#e6f4ea,stroke:#2e7d32;
    class G,M,X human;
```

## Who does what

| Column | Owner | Leaves the column when |
|---|---|---|
| **Backlog** | anyone | `/new-issue` triages it into a lane |
| **Refinement** | business analyst + product owner | both have posted their stage comment (spec; stories, priority, scope) → `Design` if `needs-design`, else `Arch Review` |
| **Design** | UI designer proposes, **the owner picks** | the owner's pick is recorded (→ Arch Review, or QA Scenarios for a fast-track tweak) |
| **Arch Review** | solutions architect | the design is approved (→ QA Scenarios) or sent back (→ Refinement); ADR written if significant |
| **QA Scenarios** | QA engineer (testing pack) — otherwise the developer | every acceptance criterion and edge case has a scenario |
| **Ready for Dev** | — | a developer starts it in its own worktree |
| **In Progress** | developer | a draft PR is open with tests |
| **QA in Progress** | reviewer + CI (+ QA engineer) | review threads answered, every CI check green on the PR head SHA, PR merged |
| **Manual QA** | a human | the human has verified the merged change |
| **Done** | a human — **only a human** | — |

Agents move cards up to **Manual QA** only, and out of **Design** only after the owner's pick. `make board-sync-apply` moves merged (closed-as-completed)
issues there automatically, because `Closes #N` closes an issue but never moves its card.

## Lanes

Triage starts with an assessment — what is being asked, and for a bug the root cause or best
hypothesis — written into the issue under `## Triage Assessment`. The lane follows from it:

| Lane | Skips | Use when (all must hold) |
|---|---|---|
| **Full** (default) | nothing | any feature, data-model/migration change, security or breaking change, size L/XL, several modules, unclear scope |
| **Fast-track** | Refinement, Arch Review | small bug fix or UI tweak, cause clear, one module, size S/M, no data-model or security surface |
| **Fast-track, layout tweak** | Refinement, Arch Review — but starts at Design (one mockup) | as fast-track, and the change alters layout, structure or interaction |
| **Express** | every agent stage and QA | nothing in the running app changes: docs, CI/tooling, agent commands |

## Design stage

The Design stage gives UI work a mockup the owner approves **before** anyone designs the
implementation or writes code — changing a picture is cheaper than changing a merged screen.

- **When:** only for issues labelled `needs-design`, set at triage (`/new-issue`) or by the business
  analyst / product owner in Refinement when the change has a user-visible UI surface. No label → the
  card goes straight from Refinement to Arch Review. Copy-, colour- or token-only fixes and the
  express lane never get Design.
- **What:** the UI designer agent reads the design guide, the issue and the existing UI, then drafts
  self-contained HTML/SVG mockups — **2–3 options** for a full-lifecycle issue, **one** for a
  fast-track layout tweak — with every state (hover, focus, disabled, loading, empty, error), mobile
  and desktop, dark mode if the project has one, WCAG 2.1 AA, and sample data only.
- **The gate:** the designer posts a `## 🏷️ UI Designer — Design` comment with the options,
  trade-offs and a recommendation, status `Waiting on owner decision`, and **stops**. Only the owner
  picks. `make board-sync` never moves a card out of `Design`, and `make board-status` refuses to
  unless `decided=1` is passed — i.e. the pick is recorded.
- **Recording the pick:** with the hub pack installed, `/hub propose` puts the options on the area's
  design page and `/hub decide` records the pick (losing options deleted, one decision-log line).
  Without it, the owner replies on the issue and the designer writes it into the comment's
  `Decision:` line.
- **Afterwards:** the accepted mockup is part of the spec. The architect, QA, the developer and
  `/code-review` check the work against it; a deviation needs an owner note on the issue. After the
  merge `/ship-issue` runs `/hub ship` (hub pack) so the design page shows what was built.

**Escape valve:** if a fast-track or express issue turns out bigger than triaged, any agent posts a
comment explaining why and moves it back to `Refinement`.

## Gates

| Gate | Checked by |
|---|---|
| No work without an issue; branch `<type>/<issue>-<slug>` | pre-push hook (core pack) |
| No commits on `{{DEFAULT_BRANCH}}` | pre-commit hook (core pack) |
| `{{DEFAULT_BRANCH}}` changes only by pull request, with CI green; no force-push, no deletion | GitHub ruleset set by `make repo-setup` (a local hook can be skipped, the server cannot) |
| A `needs-design` issue leaves Design only with the owner's recorded pick | `make board-status` (`decided=1`), `/ship-issue` stop condition |
| The UI matches the accepted mockup, or the deviation has an owner note | `/code-review` (HIGH finding H10) |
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
   It is a feature, so the lane is **full**; it adds an export button and a dialog to the task list,
   a user-visible UI surface, so it gets `needs-design`. The card starts in `Refinement`.
2. **Refinement.** The business analyst comments with the spec (columns, date format, encoding, the
   empty-export edge case, acceptance criteria, the dialog's states). The product owner adds the user
   story, priority and milestone, and puts "export as spreadsheet file" out of scope. Card → `Design`.
3. **Design.** The UI designer posts two options — A: an "Export" button in the list toolbar that
   opens a dialog with a column picker; B: an "Export CSV" item in the list's overflow menu that
   downloads at once — each with mobile/desktop, empty/loading/error states and contrast notes, and
   recommends A. The card stays in `Design`. The owner picks A; the pick is recorded (`/hub decide`,
   or the comment's `Decision:` line) and option B is deleted. Card → `Arch Review`.
4. **Arch Review.** The solutions architect checks the design against the accepted mockup and
   approves with one required change: stream the file instead of building it in memory. No new
   dependency, so no ADR. Card → `QA Scenarios`.
5. **QA Scenarios.** Scenarios are written for each criterion: export with data, empty export,
   another user's data never included. Card → `Ready for Dev`.
6. **Development.** `make worktree name=42-csv-export` creates `../{{PROJECT_SLUG}}-42-csv-export` on
   `feature/42-csv-export`. The developer implements it with tests and opens a **draft** PR whose
   body says `Closes #42` and `## Operator actions: None`. Card → `In Progress`, then `QA in Progress`.
7. **Review and CI.** `/code-review --comment` posts one review (including a check against the
   accepted mockup); each finding is fixed (reply with the
   commit SHA) or answered with a reason. Once every check is green on the PR head SHA, the PR is
   marked ready and squash-merged.
8. **After merge.** `make board-sync-apply` moves #42 to `Manual QA`; `make worktree-sync-apply`
   removes the worktree; with the hub pack, `/hub ship` moves the design to Implemented. A human checks the export on a deployed build and sets `Done`.

`/ship-issue 42` runs steps 2–8 for you, stopping whenever a human decision is needed — including
at step 3 until the owner picks; re-run it after the pick and it continues.

## Housekeeping

| Command | Does |
|---|---|
| `make repo-setup` / `make repo-setup apply=1` | shows / makes the GitHub side: creates the repository (private unless `visibility=public`), pushes the first commit, makes squash the only merge method and protects `{{DEFAULT_BRANCH}}` with a ruleset (`reviews=<n>` approvals, default 0). Changes only what differs, so it is safe to run again |
| `make board-setup` | creates the board (if none), sets the 10 statuses, creates the labels; on a board that has cards it only *adds* a missing status, keeping existing option ids when the API allows it, else tells you to add it by hand |
| `make board-status issue=42` / `… status="In Progress"` | shows / moves one card (`decided=1` to leave `Design`) |
| `make board-sync` / `make board-sync-apply` | finds / fixes cards that lag behind closed issues; epics follow their children |
| `make worktree-sync` / `make worktree-sync-apply` | finds / removes worktrees whose PR merged |
| `make cleanup` / `make cleanup-apply` | all of the above, plus other packs' housekeeping |
