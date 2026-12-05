---
description: Rules for test files, Gherkin scenarios and end-to-end specs
paths:
  - "**/*.test.*"
  - "**/*.spec.*"
  - "**/*.feature"
  - "tests/**"
  - "e2e/**"
---

# Testing rules

- **Assert behaviour, not implementation:** test what a caller or user observes (responses, rendered
  output, stored state), not private functions or call counts. Implementation-coupled tests break on
  every refactor and catch nothing.
- **Never skip, disable or loosen a test to get green** (`skip`, `only`, commented-out assertions,
  widened timeouts, catch-all mocks). Fix the code or the test; if a test is genuinely flaky,
  quarantine it with an issue link and an expiry date.
- **Deterministic:** no fixed sleeps — wait for a condition; fixed clocks and seeded randomness;
  each test creates and cleans up its own data and never depends on another test's order or leftovers.
- **Every assertion can fail:** a test with no assertions, or one that passes because the behaviour
  under test is mocked away, is not a test.
- **Scenario IDs are append-only:** never renumber or reuse one — specs, Gherkin tags and QA evidence
  point at them. A removed scenario keeps its ID, marked removed in the module doc.
- **Same PR, same docs:** adding, changing or removing a scenario updates the QA module doc
  (`docs/testing/modules/<module>.md`) in the same PR; a `.feature` scenario is mirrored there
  verbatim (title + tags). Run `make qa-docs-check`.
- **E2E selectors by role and label** (accessible name, label text), then a stable test id — never
  CSS classes, DOM position or copy that changes. Role-based selectors also prove the UI is accessible.
- **E2E asserts against the outcome,** not only that a dialog closed: check the saved data or the
  API response.
- Tests run through `make test` / `make e2e` — the same entry points CI uses.
