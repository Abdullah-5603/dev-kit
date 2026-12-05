---
description: Write BDD Gherkin scenarios for a feature and mirror them into its QA module doc. Usage: /write-gherkin <feature or entity> — <endpoints / screens> — <business rules>
---

Write Gherkin scenarios for: $ARGUMENTS

> Any agent can follow this file step by step; `$ARGUMENTS` is the text after the command.

## Steps

1. **Parse the input** — the feature or entity, the endpoints and screens it touches, and the
   business rules. If an issue number is given, read it and every comment:
   `gh issue view <N> --repo {{GITHUB_REPO}} --comments`.
2. **Resolve the module** in `docs/testing/qa-module-registry.json`. If none fits, add a module
   entry and create `docs/testing/modules/<id>.md` from `modules/_TEMPLATE.md` first.
3. **Read what exists** — §2–§5 of the module doc and the module's `.feature` file(s). Extend;
   never duplicate a scenario or renumber an ID.
4. **Take IDs** for the new scenarios: `make qa-next-id module=<id> type=BE|FE|E2E` (scans the
   default branch and open PR branches). Never compute "max + 1" from your checkout alone.
5. **Write the scenarios** — one observable behaviour per scenario, covering every dimension:

   | Dimension | At least |
   |---|---|
   | Happy path | each operation (create / read / list / update / delete / the workflow) |
   | Validation | each required field missing; each boundary (empty, zero, negative, too long, malformed) |
   | Authentication | no credentials; expired or revoked credentials |
   | Ownership | another user's record on read, update and delete (3 scenarios) |
   | Business rules | each rule named in the input or the project instructions |
   | Edge cases | empty list; not-found id; concurrent or repeated submission where it matters |

6. **Write both artefacts — mandatory:**
   - the `.feature` file (the project's configured location, e.g. `docs/testing/features/<module>.feature`),
     listed in the module's `owns.features` in the registry;
   - §5 of `docs/testing/modules/<module>.md` with the **same `Scenario:` titles and the same tags**, verbatim.
7. **Complete the doc** — a §2/§3/§4 definition row for each new ID, numbered Setup / Action /
   Assert steps in §6, a §7 traceability row (`—` where no automated test exists yet) and a
   matching §8 gap row for every `—`.
8. **Verify:** `make qa-docs-check` must pass.

## Template

```gherkin
@<module>
Feature: <Feature name>
  As a <role>
  I want to <goal>
  So that <benefit>

  Background:
    Given I am signed in as a regular user

  @happy-path @<MODULE>-BE-001
  Scenario: Create a <thing> with valid details
    When I create a <thing> with:
      | field | value      |
      | name  | "Example"  |
    Then the request succeeds
    And the <thing> is listed among my <things>

  @validation @<MODULE>-BE-002
  Scenario: Reject a <thing> without a name
    When I create a <thing> without a name
    Then the request is rejected with a validation error naming "name"

  @auth @<MODULE>-BE-003
  Scenario: Reject a request without credentials
    When I list <things> without signing in
    Then the request is rejected as unauthenticated

  @ownership @<MODULE>-BE-004
  Scenario: Cannot read another user's <thing>
    Given another user owns a <thing>
    When I request that <thing> by id
    Then it is reported as not found

  @edge-case @<MODULE>-BE-005
  Scenario: Empty list when I have no <things>
    When I list my <things>
    Then the list is empty
```

## Rules

- Titles state the observable behaviour, not the implementation ("Reject a duplicate email",
  not "Validator returns false").
- Use Given/When/Then from the user's point of view; data tables for structured input.
- Tag every scenario with its dimension and its scenario ID; tags in the `.feature` file and in
  §5 must be identical.
- A deleted scenario keeps its ID: remove it from the `.feature` file and §5, add
  `REMOVED in #<issue>` in §8. Never reuse the number.
