# Changelog

All notable changes to dev-kit. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versioning: [SemVer](https://semver.org/).

## [0.1.0] — unreleased

### Added
- `bin/kit`: `list`, `init`, `add`, `update`, `doctor`. Resolves pack dependencies, renders
  `{{PLACEHOLDERS}}`, uses checksums so updates never overwrite local edits (`*.kit-new`),
  generates `CLAUDE.md`, `.github/copilot-instructions.md` and `AGENTS.md` from one source, and
  merges `.claude/settings.json`.
- Packs: `core`, `workflow`, `testing`, `db-safety`, `release`, `cicd-actions`, `design`.
- Self-tests (`tests/run.sh`) and CI on Linux and macOS: shellcheck, pack unit tests, the install
  matrix, update behaviour, and a privacy scan.
