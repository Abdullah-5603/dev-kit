## Summary
<!-- 1–2 sentences: what this PR does and why. -->

Closes #<!-- issue number — "Closes", never "References": only Closes links and closes the issue on merge -->
<!-- Sub-issues delivered as commits in this PR:
- #<n> — <title> -->

## Changes
<!-- Bullet list or a short table: file/area — change — reason. -->
-

## Test evidence
<!-- What was run and the result. A skipped or unconfigured suite is written as such. -->
- `make check` —
- `make test` —
- `make e2e` —
- CI: every check green on the PR head SHA (`gh pr checks`). No CI? Quote the three commands' results at the head SHA.

## QA docs
<!-- When the testing pack is installed: QA module doc sections + scenario IDs added/changed/removed.
     Otherwise "n/a". If no scenario, use case or workflow changed, say so explicitly. -->
n/a

## Operator actions
<!-- Mandatory. Every step a deploy does not do by itself: env vars to set, seed/fixture runs,
     data checks after a migration, manual decisions. "None" is a valid answer. -->
- None

## Checklist
- [ ] Branch is `<type>/<issue>-<slug>` and holds one issue only
- [ ] `make check` and `make test` pass locally
- [ ] Tests cover every acceptance criterion; no skipped or assertion-free tests
- [ ] `/code-review` run; every finding fixed or answered on its thread
- [ ] `.env.example` and docs updated for any new configuration
- [ ] No secrets, credentials or personal data in the diff
- [ ] Opened as draft; marked ready only once review threads are answered and CI is green
