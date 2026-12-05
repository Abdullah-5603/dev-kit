# Design decisions

Most design decisions are one line in the **Decision log** of their area page
(`docs/design/areas/<area>.md`). Write a record here instead when a decision:

- spans several areas (a navigation model, a new shared component, a theme change), or
- changes the design guide (a token, a principle, an accessibility rule), or
- needs more than one line of reasoning to survive the people who made it.

## How to log one

1. Create `docs/design/decisions/NNNN-<slug>.md` — `NNNN` is the next number, never re-used.
2. Use this shape:

   ```markdown
   # NNNN — <decision title>

   **Status:** Accepted | Superseded by NNNN · **Date:** YYYY-MM-DD · **Issue:** #N · **Decided by:** <role>

   ## Context
   What problem, which areas, what constraints.

   ## Options
   - **A — …** trade-off in one line
   - **B — …** trade-off in one line

   ## Decision
   What was picked and why.

   ## Consequences
   What changes (guide, components, pages), what we accept as the cost.
   ```

3. Add one line to the Decision log of each affected area page, linking the record.
4. Losing options' mockups are deleted, as on area pages — the record keeps the reasoning.
5. Never edit an accepted record's decision; supersede it with a new record and set
   `Status: Superseded by NNNN` on the old one.

## Index

| # | Decision | Status | Date |
|---|---|---|---|
