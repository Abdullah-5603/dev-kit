# {{PROJECT_NAME}} — QA Master Plan

> The hub for every test scenario, workflow and step. The detail lives in [`modules/`](modules/)
> — one QA doc per module. Module scope: [`qa-module-registry.json`](qa-module-registry.json).
> Enforced by `make qa-docs-check`. This file belongs to the project; extend it freely.

**If you change what the app does, you change a module doc in the same PR.**

---

## 1. Test layers

| Layer | Question it answers | Run with | Written by | When |
|---|---|---|---|---|
| Unit | Does this function compute the right value? | `make test` | Developer | In Progress |
| Integration | Does this endpoint enforce auth, validation, ownership and its contract? | `make test` | Developer | In Progress |
| Component | Does this screen render, submit and fail correctly? | `make test` | Developer | In Progress |
| End-to-end | Can a real user complete the workflow? | `make e2e` | QA engineer | QA in Progress |
| Scenarios (Gherkin) | What do we claim the system does? | `make qa-docs-check` | BA / QA at QA Scenarios; whoever changes behaviour later | Same PR as the change |
| Manual QA | Does it look and feel right to a human? | checklist | Human | Manual QA |

Developers write unit + integration tests covering QA's acceptance scenarios **before** the PR
opens. QA turns the same scenarios into E2E specs independently — different layers, not duplicates.

**Where a scenario belongs:** pure computation → unit · HTTP status, contract or ownership →
integration · rendered state or form behaviour → component · crosses pages or needs a real
browser/device → E2E · subjective or visual → manual checklist.

---

## 2. Modules

| Module | Title | Doc | E2E specs | Gherkin |
|---|---|---|---|---|
| _none yet_ | | | | |

### Adding a module

1. Add an entry to `qa-module-registry.json`:
   ```json
   { "id": "billing", "title": "Billing & invoices", "doc": "docs/testing/modules/billing.md",
     "owns": { "routes": [], "pages": [], "specs": [], "features": [] } }
   ```
2. `cp docs/testing/modules/_TEMPLATE.md docs/testing/modules/<id>.md` and fill all 8 sections.
3. Add the row to the table above.
4. Run `make qa-docs-check` — it lists exactly what is still missing.

Configure `sources` in the registry once (globs for route files, pages, E2E specs and `.feature`
files) so the check can prove every one of them is owned by a module.

---

## 3. Keeping the docs current

| You changed… | Update in the module doc |
|---|---|
| Added an endpoint | §1 row + §2 block (all dimensions) + §6 steps + §7 row |
| Changed validation or a business rule | §2 rows + §6 assertions |
| Added a page or screen | §3 block + §6 steps + §7 row |
| Added a workflow | §4 numbered workflow (preconditions, steps, postconditions) |
| Wrote a `.feature` scenario | Mirror title + tags verbatim into §5 |
| Wrote an E2E spec | §7 row + the module's `owns.specs` in the registry |
| Deleted a scenario | Keep the ID; `REMOVED in #<issue>` row in §8 — never renumber |
| Added a route file, page, spec or feature file | Assign it to a module in the registry |
| Found something uncovered | §8 gap row with a risk and a follow-up issue |

---

## 4. QA evidence

Every hand-off to `Manual QA` records: the exact command, the specs and scenario IDs covered,
branch and commit, pass/fail, artifacts (reports, traces, screenshots), remaining gaps with issue
numbers, and the module doc sections updated. Agents may move an issue to `Manual QA`; only a
human moves it to `Done`.
