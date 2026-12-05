---
name: Bug
about: Something is broken
title: ""
labels: ["type:bug"]
---

## Summary
<!-- What is broken and its impact. -->

## Steps to reproduce
1.
2.

## Expected behaviour

## Actual behaviour

## Technical analysis
- **Where:** <!-- endpoint / screen / job / file -->
- **Root cause hypothesis:**
- **How to confirm:** <!-- failing test, log line, query -->

## Triage Assessment
**Understanding:** <!-- what is broken, impact, what the fix touches -->
**Root cause analysis:** <!-- confirmed cause or best hypothesis; fast-track needs it to be clear -->
**UI surface (needs-design):** <!-- yes if the fix alters layout, structure or interaction (add needs-design; a fast-track one starts at Design) / no for copy, colour, token or no UI -->
**Lane:** <!-- full lifecycle / fast-track -->
**Justification:** <!-- which triage checks decided it -->

## Acceptance criteria
- [ ] The bug no longer reproduces and a regression test covers it
- [ ] Existing tests still pass
