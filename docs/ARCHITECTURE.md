# How dev-kit works

dev-kit is a **kit of packs**, not a project template you fork. A template is copied once and
then drifts; a kit is installed, recorded and updated.

```mermaid
flowchart LR
  subgraph kit["dev-kit (this repo)"]
    CLI["bin/kit"]
    P1["packs/core"]
    P2["packs/workflow"]
    P3["packs/testing"]
    P4["packs/…"]
  end
  subgraph project["your project"]
    L[".kit/kit.json<br/>packs · vars · file checksums"]
    I["CLAUDE.md = AGENTS.md =<br/>.github/copilot-instructions.md"]
    F[".claude/ · .github/ · docs/ · scripts/kit/ · make/"]
  end
  CLI -- "init / add / update" --> project
  P1 & P2 & P3 & P4 --> CLI
```

## What `kit init` does

1. **Resolves packs.** `core` is always installed; each pack's `requires` is installed before it.
2. **Writes `.kit/kit.json`** — kit version and commit, the pack list, the project variables
   (`PROJECT_NAME`, `GITHUB_REPO`, `DEFAULT_BRANCH`, `BOARD_NUMBER`, …) and a checksum per
   installed file.
3. **Copies `packs/<pack>/files/`** into the project, replacing `{{VARIABLES}}`.
4. **Composes the AI instructions.** Each pack's `instructions.md` becomes a marked section of
   `CLAUDE.md`; the same text is written to `.github/copilot-instructions.md` and `AGENTS.md`, so
   Claude Code, GitHub Copilot and other agents all read the same rules. Text after the last
   marker belongs to the project.
5. **Merges `.claude/settings.json`** — permission allow/deny lists and hooks from every pack,
   plus anything the project already had.
6. **Activates git hooks** — `git config core.hooksPath .githooks`.

## Updating without losing local edits

`kit update` re-renders every kit-owned file and compares three checksums:

| Project file equals… | Result |
|---|---|
| the new kit version | nothing to do |
| the version recorded at install (unchanged locally) | replaced with the new version |
| neither, and the kit file is unchanged | kept — it is a local edit, nothing new to offer |
| neither, and the kit file changed | kept; new version written as `<file>.kit-new` to merge by hand |

Files listed in a pack's `seedOnly` (the roadmap, the ops ledger, the `Makefile`) are installed
once and then belong to the project.

## The contract that keeps packs independent

Packs never assume a stack. They call **`make check`**, **`make test`** and **`make e2e`**, and
each project sets what those run (`CHECK_CMD`, `TEST_CMD`, `E2E_CMD`). Board statuses are
resolved **by name** at run time, so no GitHub IDs are ever written into a file. Full rules:
[PACK_AUTHORING.md](PACK_AUTHORING.md).

## Why one repo of packs and not one repo per concern

The concerns depend on each other: the workflow runs the tests, waits for CI and follows the
release rules. Separate repos would need releasing in lock-step and would let a project combine
incompatible versions. One kit has one version; a project still installs only the packs it needs.
