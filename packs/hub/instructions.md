## Hub — mockups, diagrams and reference pages (hub pack)

{{PROJECT_NAME}} has **one hub**: a small static site in `docs/hub/` (open `docs/hub/index.html`,
or `make hub-serve`). Procedure: `/hub` (`.claude/commands/hub.md`). Never start a second hub, a
separate design document, a standalone diagram file or a new artifact — add a page to the hub.

- **The repo copy is the source of truth.** Every hub change is a repo edit committed on the
  issue's branch and reviewed in its PR; after the merge, `/hub publish` updates the published
  copies. This project publishes to: **`{{HUB_TARGET}}`** (`HUB_TARGET` in `.kit/kit.json`:
  `pages` = GitHub Pages via `.github/workflows/hub-pages.yml`; `artifact` = one private claude.ai
  artifact whose slug is `HUB_ARTIFACT_SLUG`, updated in patch mode with `base_version`, never
  replaced and never duplicated; `both`; `none` = repo only).
- **Tabs:** Product · Designs · System design · Workflows · QA · CI/CD · Security · Environment ·
  Integrations. Each has a pinned entry page and one table in `index.html` (one row per page,
  between `HUB:<TAB>:START/END` markers).
- **Design pages** — `designs/<area>.html`, one per app area, created on first use. Read
  `designs/guide.html` first. Four parts, in order: **Implemented** (live, matches what was built,
  issue + PR) · **Accepted** (owner-approved, not built) · **Proposed** (options A/B/C awaiting the
  owner) · **Decision log** (one text line per decision — never a mockup).
- **When the owner picks an option** (`/hub decide`), it moves to Accepted and **every losing
  option is deleted**, leaving one Decision log line. *Why:* stale alternatives get built by
  mistake; the log keeps the reasoning. Never decide for the owner — if the pick is unclear, ask.
- **The Design lifecycle stage** (issues labelled `needs-design`) lives here: the UI designer
  proposes with `/hub propose`, the owner's pick is recorded with `/hub decide`, and the accepted
  mockup is part of the issue's spec.
- **Diagrams** — `diagrams/<slug>.html`, one idea per page (Current / Planned / Change log), drawn
  **only** with the hub's diagram kit (JSON spec → SVG, format at the top of
  `docs/hub/assets/diagram.js`). No screenshots, exports or other diagram tools.
- **Reference pages** (Product, Workflows, QA, CI/CD, Security, Environment, Integrations) explain
  what lives in the repo and name it in `HUB:SOURCE`; when they disagree, the repo wins.
- **Verified stamps:** diagrams and reference pages carry `Verified against <branch> @ <sha7> ·
  <date>`, checked against code and config, not docs. Older than 60 days → re-check before relying
  on it (`make hub-status` lists them).
- **After a merge:** `/hub ship <area|diagram> — <title> — <PR>` moves Accepted → Implemented,
  updates affected diagrams and reference pages, then `/hub publish`.
- **Self-contained:** nothing loads from the network (no remote images, fonts or scripts) and links
  are relative, so the hub works offline, on Pages and as an artifact. `make hub-check` enforces
  the markers, stamps, index rows, diagram specs, links and this rule (pre-commit hook).
- **Never put secrets, keys, real user data or customer content in the hub** — sample data must
  be clearly fictional. A published hub may be read by more people than the repository.
- **WCAG 2.1 AA is the floor for every UI change and mockup** — contrast 4.5:1 text, 3:1 large
  text and UI parts; full keyboard access; visible focus (never remove it); semantic elements
  (never a `div`/`span` as a button); labelled controls; state never by colour alone. A frontend
  PR states how each was checked.
