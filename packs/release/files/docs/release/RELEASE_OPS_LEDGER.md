# Release Ops Ledger

> **What this is:** the running list of operator steps that merged PRs have created but that a
> deploy does **not** perform by itself — data scripts and seeds, environment variables to add or
> change, data-fix migrations whose effect must be checked in the deploy log, manual admin
> decisions, pre-deploy checks.
>
> **Why:** the internal release notes must list every such command; reconstructed from memory at
> release time, some are always missed.

## Rules

1. **A PR whose `## Operator actions` section is not "None" adds a row to Pending in the same PR.**
   A PR that needs an operator step and has no row is a review finding.
2. **Rows are append-only until released.** Never delete a pending row; when the step is
   performed, fill its status cell with `done <date> by <who>` and a link to the evidence.
3. **At release** (`/pre-release-audit`, runbook Phase A) every Pending row is copied into the
   release's internal notes, then — after the release ships — moved under `## Archive — vX.Y.Z`.
   Nothing stays in Pending for a version that has shipped.
4. **Exact commands only.** A row someone cannot copy and run is not finished.

Row format (keep the column order):

| # | Step / command (exact) | Source | Env | Idempotent | Status staging | Status production | Notes / evidence |
|---|---|---|---|---|---|---|---|

- **#** — `P-<n>`, never re-used.
- **Source** — the PR (and issue) that created the need.
- **Env** — `staging`, `production`, `both`, `CI`, `DNS`, `human`.
- **Status** — `pending`, `done <date> by <who>`, or `n/a`.

---

## Pending

| # | Step / command (exact) | Source | Env | Idempotent | Status staging | Status production | Notes / evidence |
|---|---|---|---|---|---|---|---|
| P-1 | _Example — delete this row:_ set `EXAMPLE_FLAG=true` on the backend service | PR #0 | both | yes | pending | pending | _what to verify afterwards_ |

---

## Archive

<!-- After each release, move its rows here under a heading, newest release first:

## Archive — vX.Y.Z

| # | Step / command (exact) | Source | Env | Idempotent | Status staging | Status production | Notes / evidence |
|---|---|---|---|---|---|---|---|
-->
