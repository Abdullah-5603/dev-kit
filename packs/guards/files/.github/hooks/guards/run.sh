#!/usr/bin/env bash
# guards — GitHub Copilot preToolUse hook wrapper, managed by dev-kit (guards pack).
#
# Usage: run.sh tool-guardian|secret-scanner   (stdin: Copilot hook JSON)
#
# Runs the SAME script Claude Code uses (.claude/hooks/<name>.mjs) with --copilot, so both
# AI tools make identical decisions. The script prints {"permissionDecision":"deny",…} to
# block, or nothing to allow.
#
# Copilot fails CLOSED when a preToolUse hook exits non-zero, so this wrapper always exits 0:
# blocking happens only through the JSON decision. Without Node (or the script) the guard is
# skipped with a warning on stderr rather than bricking the agent.
set -euo pipefail

name="${1:-}"
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"

skip() {
  printf '[guards] %s — %s skipped, tool call allowed.\n' "$1" "${name:-hook}" >&2
  cat >/dev/null 2>&1 || true
  exit 0
}

case "$name" in
  tool-guardian|secret-scanner) ;;
  *) skip "unknown hook name '${name}'" ;;
esac

script="$root/.claude/hooks/$name.mjs"
command -v node >/dev/null 2>&1 || skip "node is not installed"
[[ -f "$script" ]] || skip "$script is missing"

if ! CLAUDE_PROJECT_DIR="$root" node "$script" --copilot; then
  printf '[guards] %s exited with an error; tool call allowed.\n' "$name" >&2
fi
exit 0
