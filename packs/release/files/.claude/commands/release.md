---
description: Drive a release step by step — release branch, version bump, notes, ops ledger, pre-release audit, tag, publish, back-merge — stopping for a human at every irreversible step. Usage: /release <version> — e.g. /release v1.3.0 (or /release hotfix v1.2.4)
---

Drive the release of {{PROJECT_NAME}}: $ARGUMENTS

Rules: `docs/release/RELEASE_STRATEGY.md`. Checklist: `docs/release/RELEASE_RUNBOOK.md`.
Track progress in a release issue and tick the runbook boxes as you go.

## Hard rules

- **Never push, tag-push, publish a GitHub Release or deploy yourself.** Print the exact command
  and wait for the human to say it is done.
- **STOP** at each 🛑 below and wait for an explicit "yes" from the human. Silence is not a yes.
- If any step fails, stop and report — never work around a refusal (dirty tree, version mismatch,
  red CI, NO-GO).
- Scratch files (notes drafts, audit reports) go in a scratch directory outside the working tree.

## 0. Decide the version

1. `git fetch --tags origin && git describe --tags --abbrev=0` — the last release.
2. `make release-changelog` — what changed since. Propose the bump with the reason
   (breaking → MAJOR, `feat` → MINOR, only fixes → PATCH). If `$ARGUMENTS` names a version that
   disagrees with the commits (e.g. PATCH with a `feat!`), say so.
3. If `$ARGUMENTS` starts with `hotfix`, follow **Hotfix** at the end instead.

🛑 Confirm the version with the human.

## 1. Release issue + branch

1. Find or create the tracking issue: `gh issue list --repo {{GITHUB_REPO}} --search "Release vX.Y.Z in:title"`;
   create it with the runbook phases as a checklist if missing.
2. Check `{{DEFAULT_BRANCH}}` CI is green: `gh run list --repo {{GITHUB_REPO}} --branch {{DEFAULT_BRANCH}} --limit 5`.
   Red → stop.
3. `make release-branch version=X.Y.Z` (clean tree required; creates the branch locally).
4. Ask the human to run `git push -u origin release/vX.Y.Z`. 🛑 Wait.

## 2. Bump versions

1. `make release-bump version=X.Y.Z dry=1` — show the list; then `make release-bump version=X.Y.Z`.
2. `git diff --stat`, then commit on the release branch:
   `git commit -am "chore(release): bump version to X.Y.Z"` (plus any refreshed lockfile).

## 3. Notes

1. From `make release-changelog` and the merged PRs (`gh pr list --repo {{GITHUB_REPO}} --state merged --base {{DEFAULT_BRANCH}} --search "merged:>=<last tag date>"`), draft:
   - **External** — user-visible features, fixes, breaking changes in plain language.
   - **Internal** — every operator step from `make release-pending` (copied verbatim, exact
     commands, in run order), every new migration with its rollback path, dev/ops work,
     deployment info.
2. Move the external entries into `CHANGELOG.md` (`## [X.Y.Z] - <date>`, fresh `## [Unreleased]`
   above) and commit.
3. Create the draft release (it stays a draft):
   `gh release create vX.Y.Z --repo {{GITHUB_REPO}} --draft --target release/vX.Y.Z --title "vX.Y.Z — <title>" --notes-file <scratch>/notes.md`
   — creating a **draft** is safe; it does not create the tag until published. Ask before running
   it if the project prefers to draft by hand.

🛑 Human reviews both note sections.

## 4. Audit

1. Ask the human to push the release-branch commits; wait for CI on the new head SHA.
2. Run `/pre-release-audit vX.Y.Z` (`.claude/commands/pre-release-audit.md`) and post the report
   on the release issue.
3. **NO-GO** → list the blocking items and stop. Fixes land on the release branch (PR or commit
   per project rules), then re-audit.
4. **GO with WARNs** → 🛑 the release owner accepts each WARN in the release issue.

## 5. Staging

Per the strategy's **Environments** table: ask the human to deploy the release branch to staging,
run the operator steps there, check health and do the smoke test (audit dimension 8). Record
results in the ledger's staging column. 🛑 Wait for "staging is green".

## 6. Tag

🛑 Ask: "Tag vX.Y.Z at <sha7> on release/vX.Y.Z?" On yes:

```bash
make release-tag version=X.Y.Z confirm=1   # checks branch, clean tree, manifest versions
```

Then print — do not run — `git push origin vX.Y.Z`.

## 7. Production + publish

1. Human deploys the tag to production, runs the operator steps, checks health. 🛑 Wait.
2. 🛑 Only after production health is green: human publishes —
   `gh release edit vX.Y.Z --repo {{GITHUB_REPO}} --draft=false`.
3. Ledger: move this release's Pending rows under `## Archive — vX.Y.Z` with their dates (via a
   PR, like any change).

## 8. Back-merge and close

1. Open the PR `release/vX.Y.Z → {{DEFAULT_BRANCH}}` (`gh pr create --repo {{GITHUB_REPO}} --base {{DEFAULT_BRANCH}} --head release/vX.Y.Z`).
   The release branch is exempt from the `Closes #` rule; reference the release issue instead.
2. **Do not delete the release branch.**
3. After merge: close the milestone and the release issue; `make board-sync-apply` if the
   workflow pack's board sync is in use.

## Hotfix

1. `git fetch --tags && git switch -c hotfix/<description> vX.Y.Z` — from the **production tag**.
2. Minimal fix; `make check && make test`; PR to `{{DEFAULT_BRANCH}}` titled `[HOTFIX] …`.
3. Cut `release/vX.Y.(Z+1)` from the hotfix branch, then steps 2–8 above with a short changelog.
   Audit still runs; dimension 8 may be a focused smoke test of the fixed path.

## Rollback (if production breaks)

`git diff --name-only <last-good-tag>..<bad-tag> -- <migrations dir>` — empty: redeploy the
previous release (human). Non-empty: **do not roll back**; forward-fix through the hotfix flow.
Either way, open an incident issue the same day.
