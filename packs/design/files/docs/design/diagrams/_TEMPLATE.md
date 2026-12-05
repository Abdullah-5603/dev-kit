# <Diagram title>

> Copy to `docs/design/diagrams/<slug>.md`. One idea per diagram — split rather than cram.
> Mermaid renders on GitHub; keep labels short and the direction consistent (`LR` for flows,
> `TB` for hierarchies).

**Category:** Platform | Data | Product flow | User journey
**Related:** _area pages (`../areas/<area>.md`), decision records_
**Sources checked:** _the files / config this diagram was verified against_

## Current

`Verified against <branch> @ <sha7> · <YYYY-MM-DD>`

<!-- Verify against code and config, not docs. Anything you could not confirm is written as a
     note below the diagram, never drawn as fact. Re-check when the stamp is older than 60 days. -->

```mermaid
flowchart LR
  user([User]) --> app[App]
  app --> api[API]
  api --> db[(Database)]
```

_Notes: …_

## Planned

_Approved changes not built yet, each linked to its issue or decision record. Usually empty._

## Change log

<!-- One line per change, newest first.
- YYYY-MM-DD — <what changed> (#issue / PR #N) — re-verified @ <sha7>
-->
