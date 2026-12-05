# Deploy and rollback

## Before deploying
1. The ref is a release branch or tag with a green full CI run at that exact commit.
2. List the migrations it adds since the last deploy:
   `git diff --name-only <last-deployed>..<ref> -- <migrations dir>`.
3. Every pending operator step (ledger rows, env vars) for this release is done or scheduled first.
4. Know the previous good build's id — that is the rollback target.

## Deploying
- The deploy platform builds the ref and, on start, runs the migration tool's **deploy/apply**
  command (never a development/reset command) before starting the app. A short retry loop around
  the migration absorbs a database that is still starting.
- Services that cache an upstream address (a reverse proxy in front of the app) are redeployed
  **after** the service they point at.

## After every deploy — health check
1. Call the health endpoint; it must return success and a connected database.
2. Read the deploy logs for the migration step: every migration applied, none failed.
3. Smoke one real user path (sign in, load the main page).
4. Record the evidence (commit SHA, health response, time) in the release notes or the issue.

A green build with a failing health check is almost always a crash loop at start — a migration,
a missing env var, or a dependency the app cannot reach. Logs first, then fix.

## Rollback decision

```
Did the bad deploy include a migration?
├─ no  → redeploy the previous good build (platform "redeploy"), or revert the commit on the
│        deployed branch; revert it on the default branch too so the fix is not lost.
└─ yes → do NOT roll back the code. Forward-fix: a corrective migration plus code, through the
         normal PR flow (hotfix branch from the deployed tag if the default branch has unreleased work).
```

Why: old code against a migrated schema fails in ways no test covered, and down-migrations that
drop data cannot be undone.

## Never
- Run a development/reset migration command against a shared or real database.
- Override a data-loss refusal from the migration tool.
- Put an environment's "reset all data" seed flag on a shared environment.
- Enable app sleep / scale-to-zero on a database or on a service whose shutdown handler exits cleanly
  under a restart-on-failure policy — it may never come back.
