---
description: Post a dev summary comment on a GitHub issue and move its card (QA in Progress while the PR is open; the board sync moves it to Manual QA after merge). Usage: /dev-summary <issue number> — <root cause/feature> — <PR number>
---

Post a dev summary and move the card for: $ARGUMENTS

## Instructions

1. **Parse:** issue number, root cause / feature description, PR number.
2. **Gather context:**
   ```bash
   gh issue view <N> --repo {{GITHUB_REPO}} --comments
   gh pr view <PR> --repo {{GITHUB_REPO}} --json state,headRefOid,headRefName,additions,deletions,changedFiles,mergeCommit
   gh pr diff <PR> --repo {{GITHUB_REPO}} --name-only
   gh pr checks <PR> --repo {{GITHUB_REPO}}
   ```
   If a summary for this PR is already on the issue, stop — never post twice.
3. **Test coverage:** find the test files that cover the changed code; list only real files.
4. **CI evidence:** every check green on the PR head SHA (names + `sha7`). No CI → quote the local
   `make check && make test && make e2e` results at that SHA (the PR comment that holds them).
5. **Design:** when the issue had a Design stage, link the accepted mockup (hub area page entry or
   the `Decision:` line of the UI designer's comment) and state that the build matches it — or list
   each deviation with the owner note that approved it.
6. **QA docs:** when the testing pack is installed, name the module doc, the sections and scenario
   IDs; otherwise, or when nothing changed, say so explicitly.
7. **Milestone:** set it if missing — `gh issue edit <N> --repo {{GITHUB_REPO}} --milestone "<name>"`.
8. **Write the comment** from the template to a file outside the working tree and post it:
   `gh issue comment <N> --repo {{GITHUB_REPO}} --body-file <file>`.
9. **Move the card:** PR still open → `make board-status issue=<N> status="QA in Progress"`.
   PR merged → run `make board-sync-apply` (moves it to `Manual QA`). Never `Done`.

---

## Template

```markdown
## 🛠️ Developer — Dev Summary

### Root cause / what was built
<what caused the bug, or what was missing for the feature>

### Changes
| Change | Files | Why |
|---|---|---|
| <label> | `path/a`, `path/b` | <reason> |

### PR
- #<PR> (`<branch>`) — <open / merged at `<sha7>`> · <N> files, +<a> / −<d>

### CI evidence
| Item | Detail |
|---|---|
| Checks on the PR head | <N/N green> on `<sha7>` (`gh pr checks`) — or "no CI: local results in <comment link>" |
| Head SHA | `<sha7>` — equals the PR head |

### Accepted design
<link to the accepted mockup + "matches" / deviations with their owner notes — or "n/a (no Design stage)">

### Acceptance criteria
- [x] <criterion> — <test that proves it>
- [ ] <criterion> — needs manual verification: <how>

### Test coverage
| Type | File | Status |
|---|---|---|
| Unit | `<path>` | created / updated / existing |
| Integration | `<path>` | created / n/a |
| End-to-end | `<path>` | created / n/a (no runtime surface) |

### QA docs
<module doc + sections + scenario IDs — or "No scenario, use case or workflow changed." Silence is not an answer.>

### Operator actions
<steps a deploy does not do by itself — or **None**>

---
**Status:** Moving to → `QA in Progress`
```

## Rules
- Post on the **issue**, not the PR — the issue is the record.
- List every changed file; the coverage table lists real test files only.
- UI changes: add a line confirming keyboard access, visible focus, labels and contrast were checked.
- The status line names the column you actually moved the card to (`QA in Progress`, or `Manual QA`
  via the board sync after merge).
