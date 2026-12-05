---
description: Keep design work in docs/design/ — area pages (Implemented / Accepted / Proposed / Decision log) and Mermaid diagrams. Usage: /design propose <area> — <title> — <issue> | /design decide <area> — <picked> — <reason> | /design ship <area> — <title> — <PR> | /design diagram <slug> | /design status
---

Run the design workflow for {{PROJECT_NAME}}: $ARGUMENTS

## Where things live

| What | Path |
|---|---|
| Design guide (read before proposing) | `docs/design/DESIGN_GUIDE.md` |
| One page per app area | `docs/design/areas/<area>.md` (from `areas/_TEMPLATE.md`) |
| Mockups for an area | `docs/design/areas/<area>/<issue>-<slug>[-option-a].html` (or `.svg`/`.png`), or a link |
| Cross-area decision records | `docs/design/decisions/NNNN-<slug>.md` (see its README) |
| Diagrams | `docs/design/diagrams/<slug>.md` (from `diagrams/_TEMPLATE.md`) |

`<area>` is a short kebab-case id for a part of the app (`auth`, `settings`, `onboarding`, …). If
the project keeps a module list (e.g. the testing pack's module registry), use the same ids.
Mockups are self-contained (inline CSS, no remote assets) so they open from a checkout.

Every subcommand ends the same way: changes are committed on the issue's branch and land through a
PR like code. Never commit to `{{DEFAULT_BRANCH}}`. Report the files you changed.

## `/design propose <area> — <title> — <issue>`

1. `gh issue view <issue> --repo {{GITHUB_REPO}} --comments` — understand the problem and who it is for.
2. Read `docs/design/DESIGN_GUIDE.md`, the area page (if any) and its **Implemented** entries —
   proposals build on what exists.
3. Create `docs/design/areas/<area>.md` from the template if it does not exist yet.
4. Make each option a mockup file (`…-option-a.html`, `…-option-b.html`; one file if there is
   only one option). Meet the guide's mockup checklist: real copy, empty/loading/error states,
   narrow + wide, dark mode if applicable, accessibility notes.
5. Under **Proposed**, add one heading for the decision with an entry per option:
   `Option A — <name>`, one-line trade-off, link to the mockup, `Issue: #<issue>`, date.
6. Comment on the issue with the options and the trade-offs, asking the owner to pick.

## `/design decide <area> — <picked> — <reason>`

Only on the owner's explicit choice — never pick on their behalf.

1. Move the picked option from **Proposed** to **Accepted** (status `Accepted`, keep issue + date).
2. **Delete every losing option's mockup file** and its Proposed entry (`git rm`). Nothing stays
   behind "for reference" — the log is the reference.
3. Add one line at the top of **Decision log**:
   `- YYYY-MM-DD — #<issue> <title>: picked <option> (<reason>); rejected <others> (<why, one phrase each>). — <who decided>`
4. If the decision spans areas or changes the guide, also write a record in `docs/design/decisions/`
   and link it from the log line.
5. Comment the decision on the issue.

## `/design ship <area> — <title> — <PR>`

Run after the PR that builds an Accepted entry has merged.

1. `gh pr view <PR> --repo {{GITHUB_REPO}}` — confirm it is merged; note what was actually built.
2. Move the entry from **Accepted** to **Implemented**: add `PR: #<PR>`, the merge date, and
   update the mockup (or replace it with a screenshot) so it matches what shipped — Implemented
   must describe reality, including deviations from the accepted design.
3. If the change altered what a diagram shows, run `/design diagram <slug>` for it.
4. If a token or component was introduced, update `DESIGN_GUIDE.md` in the same change.

## `/design diagram <slug>`

1. Open `docs/design/diagrams/<slug>.md`, or create it from the template (ask for the title and
   category if they are not obvious).
2. Read the **code and config** the diagram describes — not just docs. List them under
   **Sources checked**.
3. Update **Current** in Mermaid. Anything you could not confirm goes in the notes, never into the
   diagram as fact. One idea per diagram; split if it grows past ~15 nodes.
4. Stamp it: `Verified against <branch> @ <git rev-parse --short HEAD> · <today>`.
5. Add a **Change log** line; move a **Planned** item to Current once it is built.
6. Check the Mermaid renders (GitHub preview, or the Mermaid live editor) before committing.

## `/design status`

Report, without changing anything:

1. Per area page: number of Implemented / Accepted / Proposed entries.
2. **Proposed** entries older than 14 days (waiting on the owner) — with issue links.
3. **Accepted** entries whose issue is closed but which were never moved to Implemented
   (`gh issue view <N> --repo {{GITHUB_REPO}} --json state`) → suggest `/design ship`.
4. Mockup files no entry links to (orphans — usually a losing option that was not deleted).
5. Diagrams whose `Verified against` stamp is older than 60 days, or missing → suggest
   `/design diagram <slug>`.
