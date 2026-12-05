# Changelog

All notable changes to dev-kit. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versioning: [SemVer](https://semver.org/).

## [0.2.0] — unreleased

### Added
- **Design stage** in the lifecycle, between Refinement and Arch Review, for issues labelled
  `needs-design`. A new UI Designer agent proposes 2–3 mockup options for full-lifecycle UI
  work, or one mockup for a fast-track layout tweak. The owner's pick is a human gate, and the
  accepted mockup is part of the spec.
- **`hub` pack**, replacing `design`: one static site per project in `docs/hub/`.
  - Tabs: Product, Designs, System design, Workflows, QA, CI/CD, Security, Environment,
    Integrations.
  - A dependency-free diagram kit, four-part design pages, and pages stamped as verified
    against a commit.
  - `/hub` with `propose`, `decide`, `ship`, `diagram`, `page`, `status` and `publish`.
  - `hub-check` guard.
- `kit init --hub pages|artifact|both|none` chooses where the hub is published: GitHub Pages
  (a deploy workflow), a private claude.ai artifact, or both.

### Changed
- The board has 10 statuses. `make board-setup` adds `Design` and the `needs-design` label.

### Removed
- `design` pack; its guide and templates moved into `hub`.

## [0.1.0] — 2026-12-05

### Added
- `bin/kit`: `list`, `init`, `add`, `update`, `doctor`. Resolves pack dependencies, renders
  `{{PLACEHOLDERS}}`, uses checksums so updates never overwrite local edits (`*.kit-new`),
  generates `CLAUDE.md`, `.github/copilot-instructions.md` and `AGENTS.md` from one source, and
  merges `.claude/settings.json`.
- Packs: `core`, `workflow`, `testing`, `db-safety`, `release`, `cicd-actions`, `design`.
- Self-tests (`tests/run.sh`) and CI on Linux and macOS: shellcheck, pack unit tests, the install
  matrix, update behaviour, and a privacy scan.
