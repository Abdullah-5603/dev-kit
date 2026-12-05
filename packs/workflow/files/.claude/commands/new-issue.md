---
description: Triage and create a well-structured GitHub issue, label it, and put its card on the board at the lane's start status. Usage: /new-issue <title> — <type> — <description>. Types: feature, bug, enhancement, chore, docs.
---

Create a GitHub issue for {{PROJECT_NAME}} based on: $ARGUMENTS

## Instructions

1. **Parse the input:** title, type (`feature` / `bug` / `enhancement` / `chore` / `docs`), description.
2. **Check for duplicates:** `gh issue list --repo {{GITHUB_REPO}} --state all --search "<key words>" --limit 20`.
   If one exists, report it instead of creating a second.
3. **Read `docs/planning/ROADMAP.md`** to pick the milestone. Ask for anything that cannot be
   inferred and matters: milestone, dependencies (blocks / blocked by).
4. **Initial assessment, then lane** — follow *Lane triage* below. Understand the request first (for a
   bug: root cause, or the best hypothesis and how to confirm it), then pick the lane. Both go in
   the body under `## Triage Assessment`.
5. **Build the body** from the template for the type (`feature`/`enhancement` → feature template;
   `bug` → bug template; `chore`/`docs` → chore template). The same templates live in
   `.github/ISSUE_TEMPLATE/` for humans. Write it to a file outside the working tree.
6. **Create it:**
   ```bash
   gh issue create --repo {{GITHUB_REPO}} --title "<title>" --body-file <file> \
     --label "type:<type>" --label "priority:<critical|high|medium|low>" \
     --label "size:<S|M|L|XL>" --label "lane:<full|fast-track|express>" \
     [--label needs-design] [--label security] [--label breaking-change] [--milestone "<milestone>"]
   ```
   Labels are created by `make board-setup`; if one is missing, run it (or `gh label create`).
7. **Board card at the lane's start status** (adds the issue to the board if needed):
   ```bash
   make board-status issue=<N> status="Refinement"     # full lifecycle (Design follows Refinement if needs-design)
   make board-status issue=<N> status="Design"         # fast-track with needs-design (layout tweak)
   make board-status issue=<N> status="QA Scenarios"   # fast-track otherwise
   make board-status issue=<N> status="Ready for Dev"  # express
   ```
   If the project has no board yet (`make board-status` says so), report it and suggest `make board-setup`.
8. **Report:** issue URL, lane and why, whether it needs design and why, labels, milestone, and the branch to use when work starts:
   `make worktree name=<N>-<slug> [type=fix|chore|docs]` → `<type>/<N>-<slug>`.

---

## Lane triage

**Default is the full lifecycle.** A lighter lane must be justified by these checks, in order:

1. Does it touch the data model, migrations, auth/permissions, an API contract, or UI behaviour?
   → express is **refused**; continue.
2. Is it a **feature** (new functionality), size L/XL, more than one module, or flagged
   `security` / `breaking-change`? → **full**. Features are never fast-tracked: everything in them is new.
3. Did the assessment produce a clear root cause (bug) or a clear, bounded change a developer could
   start without asking questions? No → **full**.
4. Does it change runtime behaviour? Yes → **fast-track**. No (docs, CI/tooling, agent commands) → **express**.

Then decide **`needs-design`** (the Design stage, where the UI designer drafts mockups and the owner
picks one before architecture or development):

- **Full lifecycle with a user-visible UI surface** (a new or changed screen, component, flow or
  layout) → `needs-design`. Unsure? Leave it off and say so — the BA/PO add it in Refinement if needed.
- **Fast-track that alters layout, structure or interaction** → `needs-design`, and the card starts
  at `Design` (one mockup) instead of `QA Scenarios`.
- **Copy-, colour- or token-only fixes, no UI surface, and the express lane** → never.

| Lane | Stages | Start status |
|---|---|---|
| Full | Refinement (BA + PO) → [Design, if `needs-design`] → Arch Review (SA) → QA Scenarios → Ready for Dev → … | `Refinement` |
| Fast-track, `needs-design` | Design (one mockup) → QA Scenarios → Ready for Dev → … | `Design` |
| Fast-track | QA Scenarios → Ready for Dev → … (no BA/PO/SA) | `QA Scenarios` |
| Express | Ready for Dev → … (no agent stages, no QA) | `Ready for Dev` |

QA is skipped only in the express lane. Any agent may later bounce a fast-track/express issue back
to `Refinement` with a comment explaining why.

---

## Feature template

```markdown
## Summary
<1–2 sentences: what and why>

## User story
As a <persona>, I want <capability> so that <benefit>.

## Acceptance criteria
- [ ] <testable, specific>
- [ ] <…>

## Triage Assessment
**Understanding:** <2–3 sentences — what is requested, why, what it touches>
**Affected area:** <modules / layers / files>
**UI surface (needs-design):** yes — <screen/flow> / no — <why not>
**Lane:** full lifecycle / fast-track / express
**Justification:** <which triage checks decided it>

## Technical notes
<known constraints, affected data/contracts/screens — optional, refinement fills this in>

## Out of scope
- <excluded>

## Dependencies
- Depends on: <#N or none> · Blocks: <#N or none>

## Definition of done
- [ ] Acceptance criteria covered by automated tests
- [ ] `make check` and `make test` green; CI green on the PR head
- [ ] Docs updated (user-facing behaviour, config, `.env.example`)
- [ ] Operator actions listed in the PR (or `None`)
```

## Bug template

```markdown
## Summary
<what is broken and its impact>

## Steps to reproduce
1. <step>
2. <step>

## Expected behaviour
<…>

## Actual behaviour
<…>

## Technical analysis
- **Where:** <endpoint / screen / job / file>
- **Root cause hypothesis:** <analysis>
- **How to confirm:** <failing test, log line, query>

## Triage Assessment
**Understanding:** <what is broken, impact, what the fix touches>
**Root cause analysis:** <confirmed cause or best hypothesis — fast-track needs this to be clear>
**UI surface (needs-design):** yes — the fix alters layout/structure/interaction / no — copy, colour, token or no UI
**Lane:** full lifecycle / fast-track / express
**Justification:** <which triage checks decided it>

## Acceptance criteria
- [ ] Bug no longer reproduces; a regression test covers it
- [ ] Existing tests still pass
```

## Chore / docs template

```markdown
## Summary
<what and why>

## Tasks
- [ ] <task>

## Triage Assessment
**Understanding:** <what changes and that nothing in the running app does>
**Lane:** express (or fast-track / full — say why)
**Justification:** <which triage checks decided it>

## Done when
- [ ] <verifiable outcome>
```

## Label guide

| Category | Labels |
|---|---|
| Type | `type:feature`, `type:bug`, `type:enhancement`, `type:chore`, `type:docs` |
| Priority | `priority:critical` (blocks the milestone), `priority:high`, `priority:medium`, `priority:low` |
| Size | `size:S` (< 2 h), `size:M` (2–6 h), `size:L` (6–16 h), `size:XL` (split it first) |
| Lane | `lane:full`, `lane:fast-track`, `lane:express` |
| Design | `needs-design` (UI surface: a mockup the owner approves — see *Lane triage*) |
| Flags | `security` (auth, permissions, data exposure), `breaking-change` (changes a contract) |

## Rules
- Every body has `## Triage Assessment`; every acceptance criterion is testable.
- An epic lists its children as `- [ ] #N` task-list lines (or GitHub sub-issues) — that is what
  lets the board sync move it when the children are done.
- List dependencies; a missing "blocked by" is a silent blocker.
- PRs for this issue will say `Closes #<N>`.
