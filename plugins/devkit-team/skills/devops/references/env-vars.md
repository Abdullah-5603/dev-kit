# Environment variables and secrets

## One PR, four places

| # | Place | Who |
|---|---|---|
| 1 | The example env file (`.env.example` or equivalent) — name, safe placeholder, one-line comment | developer |
| 2 | The env reference doc — purpose, required/optional, default, which service, secret yes/no | developer |
| 3 | The deploy platform's variables for every environment | **operator** (record in `## Operator actions` + ledger row) |
| 4 | CI secrets/variables, only if CI needs the value | **operator** |

Read configuration through the app's single config module, never scattered direct reads, so a
missing required value fails at boot with a clear message instead of at first use.

## Rules
- **Never a secret in a client-side (browser-bundled) variable** — the build inlines it into public files.
- Secrets never in the repo, in example files (use placeholders), in logs, or in CI output.
- A required secret missing outside development stops the app from booting; do not fall back to a
  weak default.
- Renaming: add the new name, read both for one release, then remove the old (expand → contract).
- Removing: drop the read in code first, then the variable from each platform in a later release.
- A value that differs per environment is configuration, not a code constant; a value that never
  differs (a cost factor, a protocol constant) is a committed constant, not an env var.

## Review checklist
- [ ] All four places covered (or the PR says why one does not apply)
- [ ] Secret? Marked as such in the reference doc; not client-side; not logged
- [ ] Default safe for production, or no default and the app refuses to boot
- [ ] Operator step written as an exact instruction with the target environments
