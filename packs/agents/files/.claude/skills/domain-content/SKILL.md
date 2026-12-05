---
name: domain-content
description: "Rules for writing, reviewing and fact-checking content about {{PROJECT_NAME}}'s business domain — help articles, explainer and tooltip copy, FAQs and content seed data: tier-1 sources, a claims ledger per piece, education not advice, changeable figures kept in data not prose, and house style. A template the project fills in. Use when drafting or editing domain copy, checking whether a figure or rule is current, choosing a source, or reviewing content for advice or compliance problems."
---

# Domain content — {{PROJECT_NAME}}

> **Template.** Owned by the project after install (`kit update` never touches it). Replace every
> `<…>`, then delete this note.

**Domain:** <the business domain, audience and jurisdiction>.
**Sources:** [references/sources.md](references/sources.md) — the only sources content may cite.

## 1. Sources

- Cite **tier-1** sources only (regulators, statutes, standards bodies, official publications of the
  organisation that sets the figure). Tier-2 (reputable press, industry bodies) may support context,
  never a figure. Anything else is not a source.
- Open the source and read the figure there; record the URL or document name and the date checked.
- A source not in the registry is proposed for it first (with its tier and why), not silently used.

## 2. Claims ledger — one per piece

Every factual claim in a piece is listed beside it (in the PR description, or a ledger file the
project keeps under `<path>`):

| # | Claim (as written) | Source (tier) | Checked on | Volatile? | Where the figure lives |
|---|---|---|---|---|---|

A piece with an unledgered claim is not ready for review. Re-check volatile claims on a schedule
(<cadence>) and whenever the source announces a change.

## 3. Education, not advice

- Explain how something works and what to consider; never tell the reader what *they* should do.
- No recommending, ranking or endorsing named commercial products or providers.
- State limits plainly (<e.g. what a guarantee or protection does and does not cover>).
- Add the project's standard disclaimer where content could be read as advice: <disclaimer text or file>.

## 4. Changeable figures live in data, not prose

Rates, thresholds, limits, fees and dates that change go in the app's data (<table/file/config>),
and the copy reads them. A figure typed into prose goes stale silently; a figure in data has one
place to update and a "last checked" date.

## 5. Style

- Audience: <reading level, tone>. Short sentences; define a term the first time it appears.
- Numbers: <currency format, units, rounding rule>. Never round to make a number read better.
- Dates: absolute (<format>), never "this year" or "recently".
- Region/jurisdiction stated when a rule is local.
- <project-specific style rules>

## 6. Content seeders

Content shipped as seed data is **preserve-first**: a re-run inserts what is missing and never
overwrites an edit made in the app's admin. Changing shipped content is a deliberate, versioned
update.

## Review checklist
- [ ] Every claim ledgered with a tier-1 source and a check date
- [ ] No advice, no product ranking or endorsement
- [ ] Volatile figures read from data, not typed into prose
- [ ] Style rules above; disclaimer where needed
