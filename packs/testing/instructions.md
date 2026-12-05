## Testing & QA

### Test pyramid and ownership

| Layer | Run with | Written by | When |
|---|---|---|---|
| Unit (logic, validation) | `make test` | Developer | In Progress |
| Integration (API: auth, validation, ownership, contract) | `make test` | Developer | In Progress |
| End-to-end (real user workflow) | `make e2e` | QA engineer | QA in Progress |
| Gherkin scenarios (`.feature` + module doc §5) | `make qa-docs-check` | BA/QA at QA Scenarios; whoever changes behaviour later | Same PR as the change |
| QA module doc (`docs/testing/modules/<module>.md`) | `make qa-docs-check` | Whoever changes the scenario | Same PR as the change |

The developer writes unit + integration tests covering QA's acceptance scenarios **before** the
PR opens. QA writes the E2E specs from the same scenarios independently — different layers, not
duplicates. Most tests belong low in the pyramid; E2E covers the main journeys, not every branch.

### QA docs sync rule (hard)

`docs/testing/QA_MASTER_PLAN.md` is the hub; `docs/testing/modules/<module>.md` holds each
module's detail in 8 mandatory sections (1 Surface Map · 2 Backend Scenarios · 3 Frontend
Scenarios · 4 End-to-End Workflows · 5 Gherkin Scenarios · 6 Test Steps · 7 Traceability ·
8 Gaps & Removed); `docs/testing/qa-module-registry.json` says which module owns each route,
page, E2E spec and `.feature` file.

> **A change that adds, modifies or removes a scenario, use case or workflow updates the
> affected `docs/testing/modules/<module>.md` in the same PR.** Gherkin scenarios are mirrored
> verbatim (title + tags) into that doc's §5; an E2E spec gets a §7 traceability row; a new
> route, page, spec or feature file is assigned to a module in the registry.

A scenario recorded in only one place is a scenario half the toolchain cannot see.

### Scenario IDs

- Form: `<MODULE>-BE-nnn` (backend/API), `<MODULE>-FE-nnn` (UI), `<MODULE>-E2E-nnn` (workflow);
  `<MODULE>` is the registry id upper-cased, `nnn` three or more digits.
- **Append-only.** Never renumber or reuse an ID — specs, Gherkin tags and QA evidence cite it.
  A deleted scenario keeps its ID and gets a `REMOVED in #<issue>` row in §8.
- Take the next free number from the default branch **and** open PR branches, not only your
  checkout: `make qa-next-id module=<id> type=BE|FE|E2E` (fetches, then scans every remote branch).
  Two branches that both take "max + 1" from their own checkout collide silently on merge.

### E2E gate

- An issue needs a **merged** E2E spec covering its main acceptance scenarios before it moves
  to `QA in Progress`. Express-lane issues (no runtime surface) are exempt.
- A spec is not green when it is skipped, has no assertions, asserts only that a dialog closed
  or a page loaded, or passes only by mocking the thing under test. Assert on the observable
  outcome (persisted data, the API response, the rendered result).
- Quote in the dev summary: the spec file(s), the PR that merged them, and the module doc
  sections + scenario IDs added or changed — or state explicitly that no scenario changed.

### QA docs gate

Before `QA in Progress` the module doc is updated for every scenario, use case or workflow the
issue touched. Express-lane issues with no runtime surface are exempt.

### Commands and checks

- `/write-gherkin` writes the `.feature` file **and** mirrors §5, §6 and §7.
- `/write-e2e` reads the UI/source first, writes the spec, then adds the §7 row and registry entry.
- The QA engineer role: `.claude/agents/qa-engineer.md`.
- `make qa-docs-check` enforces: registry valid, docs exist, 8 sections in order, every
  configured route/page/spec/feature owned by exactly one module, owned specs cited in §7,
  `.feature` scenarios mirrored into §5 with the same tags, IDs well-formed and not defined
  twice, no doc citing a deleted spec or feature. It runs in the pre-push hook.
