#!/usr/bin/env bash
# Builds the Claude Code plugins in plugins/ from the packs, so the marketplace never drifts from
# what `kit init` installs. Run after changing an agent, skill or guard hook:
#
#   bash tools/build-plugins.sh            # rewrites plugins/
#   bash tools/build-plugins.sh <out-dir>  # writes elsewhere (tests/run.sh diffs the result)
#
# Placeholders are rendered with neutral values, because a plugin is installed without a
# .kit/kit.json. The marketplace itself is .claude-plugin/marketplace.json (edited by hand).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="${1:-$ROOT/plugins}"
VERSION="$(cat "$ROOT/VERSION")"
P="$ROOT/packs"
VARS="$(jq -nc --arg v "$VERSION" '{
  PROJECT_NAME: "this project", PROJECT_SLUG: "project", GITHUB_REPO: "<owner>/<repo>",
  GITHUB_OWNER: "<owner>", GITHUB_REPO_NAME: "<repo>", DEFAULT_BRANCH: "main", BOARD_NUMBER: "",
  KIT_VERSION: $v }')"

render() { # render <src> <dest>
  mkdir -p "$(dirname "$2")"
  jq -Rr --argjson v "$VARS" 'reduce ($v | to_entries[]) as $e (.; gsub("\\{\\{" + $e.key + "\\}\\}"; $e.value))' < "$1" > "$2"
}

manifest() { # manifest <plugin> <description> <keywords-csv>
  mkdir -p "$OUT/$1/.claude-plugin"
  jq -n --arg n "$1" --arg d "$2" --arg v "$VERSION" --arg k "$3" '{
    name: $n, version: $v, description: $d,
    author: { name: "dev-kit contributors" },
    homepage: "https://github.com/joresa/dev-kit", repository: "https://github.com/joresa/dev-kit",
    license: "MIT", keywords: ($k | split(","))
  }' > "$OUT/$1/.claude-plugin/plugin.json"
}

if [[ -d "$OUT" ]]; then
  find "$OUT" -mindepth 1 -maxdepth 1 -name 'devkit-*' -exec rm -r {} +
fi
mkdir -p "$OUT"

# ---- devkit-guards: safety hooks that work in any repository
g="$OUT/devkit-guards"
manifest devkit-guards "Safety hooks for AI agents: blocks destructive shell and database commands and stops secrets being written to files" "safety,hooks,secrets,database,guardrails"
hooks='[]'
add_hook() { # add_hook <matcher> <script-file> <status>
  hooks="$(jq -c --arg m "$1" --arg f "$2" --arg s "$3" '. + [{matcher: $m, hooks: [{type: "command",
    command: ("node \"${CLAUDE_PLUGIN_ROOT}/hooks/" + $f + "\""), timeout: 10, statusMessage: $s}]}]' <<<"$hooks")"
}
for spec in "Bash|db-safety/files/.claude/hooks/db-safety-guard.mjs|Checking for destructive database commands" \
            "Bash|guards/files/.claude/hooks/tool-guardian.mjs|Checking for dangerous shell commands" \
            "Write|Edit|MultiEdit|NotebookEdit|guards/files/.claude/hooks/secret-scanner.mjs|Scanning the write for secrets"; do
  status="${spec##*|}"; rest="${spec%|*}"; file="${rest##*|}"; matcher="${rest%|*}"
  [[ -f "$P/$file" ]] || continue
  render "$P/$file" "$g/hooks/$(basename "$file")"
  add_hook "$matcher" "$(basename "$file")" "$status"
done
jq -n --argjson h "$hooks" '{description: "dev-kit guards", hooks: {PreToolUse: $h}}' > "$g/hooks/hooks.json"

# ---- devkit-team: the agent roles and their skills
t="$OUT/devkit-team"
manifest devkit-team "AI team roles for an issue-to-release workflow: business analyst, product owner, UI designer, architect, developer, QA, DevOps, security and orchestrator, plus the DevOps skill" "agents,workflow,qa,devops,security"
while IFS= read -r f; do
  name="$(basename "$f")"
  [[ "$name" == domain-specialist.md ]] && continue # a template the project fills in
  render "$f" "$t/agents/$name"
done < <(find "$P" -path '*/files/.claude/agents/*.md' | sort)
while IFS= read -r skill; do
  name="$(basename "$skill")"
  [[ "$name" == domain-content ]] && continue # a template the project fills in
  while IFS= read -r f; do render "$f" "$t/skills/$name/${f#"$skill"/}"; done < <(find "$skill" -type f | sort)
done < <(find "$P" -type d -path '*/files/.claude/skills/*' | grep -E '/files/\.claude/skills/[^/]+$' | sort)

echo "✅ plugins written to $OUT"
