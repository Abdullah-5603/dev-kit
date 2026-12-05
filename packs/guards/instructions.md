## Agent guards

- **Shell commands are checked by the tool guardian** before they run. It denies: recursive
  `rm` of `/`, a system directory, `~`/`$HOME`, `.`, `..` or `*`; force-pushing the default
  branch (or with no explicit branch, `--all`, `--mirror`); `--no-verify` and one-shot
  `-c core.hooksPath=…`; piping a download into a shell; `chmod 777`; `mkfs`, `dd of=/dev/…`,
  redirecting to a disk device; fork bombs. It asks a human before: force-pushing a feature
  branch (prefer `--force-with-lease origin <branch>`), `git reset --hard`, `git clean -fdx`,
  changing `core.hooksPath`, deleting tags or remote refs, `gh repo|release delete`, and
  publishing a package.
- **File writes are checked by the secret scanner.** A recognisable credential (cloud key id,
  hosting/chat token, live payment key, private key block) is denied; a JWT or a quoted value
  assigned to a password/secret/token/API-key name asks first. Read secrets from the
  environment; use placeholders like `<your-api-key>` in examples. `*.example` files and
  `fixtures/` directories are not scanned.
- **A refusal is the gate working, not an obstacle.** Never retry a variant, split or encode
  the command or value, or edit a hook to get through — stop and ask a human to run it.
- Modes: `GUARD_MODE=warn` / `SECRET_SCAN_MODE=warn` only report on stderr (default `block`).
  Extra protected branches: `GUARD_PROTECTED_BRANCHES`.
- The same scripts (`.claude/hooks/tool-guardian.mjs`, `.claude/hooks/secret-scanner.mjs`)
  serve Claude Code and Copilot (`.github/hooks/guards.json`); Copilot cannot prompt, so
  ask-tier findings are denied there. Commands run from inside a program or a script file
  are not seen; the rules still apply to them. Test with `make guards-test`.
