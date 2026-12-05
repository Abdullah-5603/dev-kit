---
description: Generate a prioritised sprint plan from the roadmap and the open backlog. Usage: /sprint-plan <sprint number or "next"> — <capacity: number of items, default 8-12>
---

Generate a prioritised sprint plan for: $ARGUMENTS

## Instructions

1. **Read the sources** (one `gh` call for all issues — never one call or agent per issue):
   ```bash
   cat docs/planning/ROADMAP.md
   gh issue list --repo {{GITHUB_REPO}} --state open --limit 200 \
     --json number,title,labels,milestone,assignees,updatedAt
   gh api repos/{{GITHUB_REPO}}/milestones --jq '.[] | {title, due_on, open_issues, closed_issues}'
   ```
   Optionally `make board-sync` (dry run) first so stale cards do not distort the picture.
2. **Prioritise, in order:**
   1. Exit criteria of the current milestone that are not met
   2. `priority:critical` bugs
   3. `priority:high` items for the current milestone
   4. `priority:medium` items
   5. Tech debt / chores
3. **Size** each item (guide below); an XL item must be split into sub-issues before it is planned.
4. **Assign a role** (table below) and note the lane from the issue's `## Triage Assessment`.
5. **Flag blockers:** an item still before `QA Scenarios` (full/fast-track lanes) is not
   startable this sprint unless refinement fits in it; an item blocked by an open issue says so.
6. **Output** the plan using the template. Do not change issues unless asked.

---

## Sizing guide

| Size | Effort | Example |
|---|---|---|
| **S** | < 2 h | Fix a validation bug, add an empty state |
| **M** | 2–6 h | One new endpoint or screen with tests |
| **L** | 6–16 h | A full feature across layers with tests |
| **XL** | 16 h + | Split into sub-issues first |

## Role assignment

| Work | Role |
|---|---|
| Specs, acceptance criteria | business-analyst |
| Scope, stories, priority | product-owner |
| Architecture, new data models, dependencies | solutions-architect |
| Implementation + unit/integration tests | developer (or a stack pack's specialised developer) |
| Scenarios, end-to-end tests | QA engineer (testing pack) or developer |

---

## Template

```markdown
## Sprint <N> plan — <date range>
**Capacity:** <N items> | **Focus:** <milestone / theme>

### Milestone progress: <n/m> exit criteria met
| Criterion | Status |
|---|---|
| <criterion> | ✅ / 🔲 |

### Sprint items
| # | Issue | Title | Size | Lane | Role | Priority | Notes |
|---|---|---|---|---|---|---|---|
| 1 | #<n> | <title> | M | full | developer | 🔴 Critical | exit criterion |

### Not this sprint
- #<n> — <reason>

### Risks
- <what might block the sprint>

### Definition of done
- Every item at `Manual QA` or `Done`
- CI green on every merged PR
- No new `priority:critical` bug introduced
```

## Rules
- Never plan an XL item that has not been split.
- Keep it realistic: about 8–12 M-sized items per two-week sprint for one developer + agents.
- Process issues sequentially or in batches of ≤ 4 agents — never one agent per issue in parallel.
