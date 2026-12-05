# QA Module Doc Template

> Copy to `docs/testing/modules/<module-id>.md`, where `<module-id>` is an `id` in
> `docs/testing/qa-module-registry.json`, and replace every `<…>` placeholder.
>
> **All eight `## N. …` headings below are mandatory, verbatim and in this order** —
> `make qa-docs-check` fails otherwise. Files whose name starts with `_` are ignored by the check.
> Delete this note block in the copy.

## Scenario ID convention

| Form | Layer | Example |
|---|---|---|
| `<MODULE>-BE-nnn` | Backend / API scenario | `BILLING-BE-001` |
| `<MODULE>-FE-nnn` | Frontend / UI scenario | `BILLING-FE-014` |
| `<MODULE>-E2E-nnn` | End-to-end workflow | `BILLING-E2E-003` |

`<MODULE>` is the registry `id` upper-cased (`user-settings` → `USER-SETTINGS`), `nnn` is three or
more digits. IDs are **append-only**: specs, Gherkin tags and QA evidence reference them. Never
renumber or reuse one; a deleted scenario keeps its ID and gets a `REMOVED in #<issue>` row in §8.
Take the next free number with `make qa-next-id module=<id> type=BE|FE|E2E` — it scans the default
branch and open PR branches, not only your checkout.

---

## 1. Surface Map

What this module is, in two sentences, then the real files. Every path must exist.

**Backend** — route files / handlers and the endpoints they expose:

| # | Method | Path | Handler → service | Validation | Notes |
|---|---|---|---|---|---|

**Frontend** — pages and components:

| Page / component | Route | Access rule | Data hooks / services |
|---|---|---|---|

**Data** — tables/models touched and the field that scopes them to their owner.

**Related** — `.feature` file, ADRs, standards docs.

---

## 2. Backend Scenarios

One table per endpoint in §1. Cover every dimension below; if one does not apply, say why.

### `<METHOD> <path>` — <purpose>

| ID | Dimension | Precondition | Request | Expected response | Status |
|---|---|---|---|---|---|
| `<MODULE>-BE-001` | Happy path | 3 owned records | `GET <path>` | the 3 records | 200 |

**Dimensions:** happy path · authentication (no / expired / revoked credentials) · ownership
(another user's record is invisible) · validation (each required field missing, each boundary) ·
business rules (the module's invariants) · response contract (shape, no sensitive fields) ·
authorization for privileged endpoints (wrong role is refused).

---

## 3. Frontend Scenarios

One table per page in §1.

### `<PageName>` — `<route>`

| ID | Group | Step | Expected result |
|---|---|---|---|
| `<MODULE>-FE-001` | Render | Open the page with seeded data | Rows render with the right values |

**Groups:** navigation · render · empty state · create / edit / delete · validation messages ·
error state · loading state · filtering / sorting / pagination where present · small viewport ·
keyboard-only and screen-reader pass (accessibility) · access denied.

---

## 4. End-to-End Workflows

User journeys that cross pages or modules. One action per step, one observable result.

### Workflow `<MODULE>-E2E-001` — <name>

**Goal:** what the user wants to achieve.
**Preconditions:** seeded data, user role, feature flags.

| Step | Actor action | Observable result |
|---|---|---|
| 1 | … | … |

**Postconditions:** persisted state. **Cleanup:** how to reset for a repeat run.

---

## 5. Gherkin Scenarios

The module's scenarios, mirroring its `.feature` file **exactly** — same `Scenario:` titles, same
tags. `make qa-docs-check` compares them. A module without a `.feature` file still writes its
scenarios here and records the missing file in §8.

```gherkin
Feature: <Module>
  As a <role>
  I want to <goal>
  So that <benefit>

  @<module> @happy-path
  Scenario: <Title that states the observable behaviour>
    Given <precondition>
    When <action>
    Then <observable result>
```

Tag vocabulary: `@<module>` `@happy-path` `@validation` `@auth` `@ownership` `@business-rule`
`@edge-case` `@a11y` `@regression` `@smoke` plus one ID tag per scenario (e.g. `@<MODULE>-BE-001`).

---

## 6. Test Steps

Numbered steps for every scenario in §2–§4, with setup, action and assertion separated. A
scenario without steps here is not covered.

### `<MODULE>-BE-001` — <title>

```
Setup:
  1. Seed user A with 3 records and user B with 2
  2. Authenticate as user A
Action:
  3. GET <path>
Assert:
  4. Status 200
  5. Exactly 3 records, none owned by user B
  6. No sensitive field in the body
```

---

## 7. Traceability

Every scenario ID → its automated coverage. `—` means not covered and needs a §8 row.

| Scenario ID | Gherkin tag | E2E spec | Integration test | Unit / component test |
|---|---|---|---|---|
| `<MODULE>-BE-001` | `@happy-path` | — | `<path>` | — |

**E2E specs owned by this module** — every spec listed in this module's `owns.specs` in the
registry must be cited in this section.

---

## 8. Gaps & Removed

| # | Gap or removed ID | Layer | Risk | Follow-up issue |
|---|---|---|---|---|
| 1 | No `.feature` file yet | Scenario capture | Medium | #<issue> |

Removed scenarios: `| <MODULE>-FE-007 | REMOVED in #<issue> — <why> | … |`. Proposed (not yet
existing) spec paths may be named here; everywhere else a cited path must exist.

---

## Change log

| Date | Issue | Change |
|---|---|---|
| YYYY-MM-DD | #<issue> | Initial version |
