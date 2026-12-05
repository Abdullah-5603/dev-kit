## Design

Design work lives in the repo, in `docs/design/` — reviewed in PRs like code, procedure in
`/design` (`.claude/commands/design.md`). Read `docs/design/DESIGN_GUIDE.md` before proposing a
mockup; it is the checklist every mockup and UI change must meet.

**One page per app area:** `docs/design/areas/<area>.md` (from `areas/_TEMPLATE.md`; created the
first time something in that area is designed, never pre-created empty, never two per area).
Mockups are files in `docs/design/areas/<area>/` (HTML, SVG, images) or links. Each page has four
parts, in this order:

| Part | Holds | Mockups? |
|---|---|---|
| **Implemented** | What is live, matching what was built, with issue + PR | yes |
| **Accepted** | Owner-approved, not built yet, with its issue | yes |
| **Proposed** | Options awaiting the owner's decision (Option A/B/C) | yes, while deciding |
| **Decision log** | One text line per decision, newest first | **no — text only** |

- **When an option is picked** it moves Proposed → Accepted, **every losing option's mockup is
  deleted**, and one line is added to the Decision log (what was picked, why, what was
  rejected). *Why:* stale alternatives get built by mistake; the log keeps the reasoning.
- **When the PR merges**, the entry moves Accepted → Implemented, updated to match what was
  actually built, with the PR link.
- A decision that spans areas, or outlives one page, gets a record in `docs/design/decisions/`.
- **WCAG 2.1 AA is the floor for every UI change** — contrast 4.5:1 text / 3:1 large text and
  UI parts, full keyboard access, visible focus, semantic elements, labelled controls, state not
  by colour alone. Never use a `div`/`span` as a button; never remove a focus indicator.
  A frontend PR states how each was checked.
- **Diagrams are code:** Mermaid in `docs/design/diagrams/<slug>.md` (from `_TEMPLATE.md`) with
  **Current** / **Planned** / **Change log**. Current is verified against the code, not docs,
  and stamped `Verified against <branch> @ <sha7> · <date>`; a stamp older than 60 days is
  re-checked before anyone relies on it. One idea per diagram.
- `/design status` lists open proposals, accepted-but-unbuilt work and stale diagrams.
