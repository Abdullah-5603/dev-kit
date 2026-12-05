---
name: devops
description: "Deploy, release and infrastructure operations for {{PROJECT_NAME}}, vendor-neutral: deploying from a release branch or tag, migrations that run on deploy, health checks, rollback versus forward-fix, CI engine choice and reading a red run, environment variables and secrets, onboarding a new third-party provider, DNS and email basics, and recording operator-only steps. Use when the task involves a deploy, a release, an env var or secret, a failed deploy or CI run, a new external provider, a DNS record or an email delivery problem."
---

# DevOps — {{PROJECT_NAME}}

Vendor-neutral rules. The project's own deploy guide (if any, under `docs/`) names the platform and
the exact commands; when it disagrees with this skill, the project doc wins for *how*, this skill
for *what must be true*.

| Task | Read |
|---|---|
| Deploying, health checks, rollback, migrations on deploy | [references/deploy-and-rollback.md](references/deploy-and-rollback.md) |
| Adding, renaming or removing an env var or secret | [references/env-vars.md](references/env-vars.md) |
| Wiring a new third-party provider (auth, storage, AI, payments, messaging) | [references/new-provider.md](references/new-provider.md) |

## Rules that always hold

1. **Deploy from a release branch or tag, never from a feature branch.** What runs must be
   reproducible from a ref that does not move.
2. **Migrations run on deploy**, before the app starts. A failed migration looks like a **crash
   loop**, while the build still shows green — read the deploy logs, not the build status.
3. **Health check after every deploy**: the health endpoint must report success *and* a connected
   database. A deploy is not done until it does.
4. **Rollback = redeploy the previous good build**, unless the bad deploy included a migration —
   then **forward-fix** with a corrective migration; old code against a new schema breaks.
5. **An env var change touches four places in one PR:** the example env file, the env reference
   doc, the deploy platform's variables (operator step), and CI secrets/variables if CI needs it.
6. **No secret in a client-side (browser-bundled) env var** — everything bundled is public.
7. **Operator-only steps are written down when the PR merges**, not at release time: the PR's
   `## Operator actions` section, and a row in `docs/release/RELEASE_OPS_LEDGER.md` when the
   release pack is installed. Exact commands only.
8. **A new third-party provider is never fast-tracked:** full lifecycle with architecture review.
9. **Never print a secret** — not in logs, CI output, issue comments or chat.

## CI — reading a red run

- Say which CI engine produced a result. Separate **checks failed** (a real signal) from **the run
  could not start** (billing, runner outage, quota) — the second is an account problem; read the
  other engine's run for that commit, if the project has one, and do not merge on it.
- Compare with the latest default-branch run of the same check: pre-existing failure or regression?
- Retry a suspected flake at most once, and say so.
- CI calls `make check|test|e2e`; a command duplicated in CI config drifts from local.

## DNS and email basics

- Exactly **one** SPF record per domain — two is a permanent failure. Prefer a sending subdomain
  so the apex record never needs editing.
- Mail-related records (MX, SPF/DKIM/DMARC, mail hosts) are **never proxied** through a CDN —
  proxies do not carry mail.
- TLS between a CDN and the origin must be encrypted end to end; a mode that serves the visitor
  over HTTPS but the origin over plain HTTP is a padlock over plaintext.
- A custom domain usually needs both the routing record and an ownership-verification record; a
  missing verification record looks like a DNS failure.
- Email sending that silently no-ops when SMTP settings are missing must log that it skipped (with
  the recipient redacted) — otherwise sign-ups succeed and nobody gets mail.

## Operator-only (cannot be done from the repo)

Creating or configuring deploy-platform services and variables, DNS records, email-provider domains,
CI secrets, enabling a workflow, fixing CI billing. Record who did it and when on the issue.
