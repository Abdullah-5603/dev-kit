---
description: Rules for GitHub Actions workflow and composite action files
paths:
  - ".github/workflows/**"
  - ".github/actions/**"
---

# GitHub Actions rules

- **Least-privilege `permissions:`** — set `permissions: contents: read` (or tighter) at the top of
  every workflow and widen per job only where needed. The default token is broader than any job needs.
- **Pin third-party actions to a full commit SHA**, with the version in a comment
  (`uses: owner/action@<40-char sha> # v4.1.0`). A tag can be moved to malicious code; a SHA cannot.
- **Never `pull_request_target` with a checkout of the PR's code** — it runs untrusted code with
  write tokens and secrets. Use `pull_request`, or keep `pull_request_target` to metadata-only jobs.
- **Never echo secrets** or pass them on a command line; pass via `env:`, and never interpolate
  untrusted input (`github.event.*` expressions: titles, bodies, branch names) directly into a
  `run:` script — assign it to an env var first. Script injection runs with the job's token.
- **`concurrency`** group per workflow and ref, with `cancel-in-progress: true` for PR runs, so a new
  push cancels its superseded run.
- **`timeout-minutes` on every job** — a hung job otherwise burns minutes for hours.
- **Cache dependencies** (the setup action's built-in cache or `actions/cache` keyed on the lockfile).
- **Call `make` targets** (`make check`, `make test`, `make e2e`) instead of duplicating commands —
  CI and local runs must not drift. Shared setup goes in `.github/actions/setup-project`.
- Required checks have stable job names; renaming a job silently drops it from branch protection.
