#!/usr/bin/env bash
# dev-kit self-tests. Run: tests/run.sh   (CI runs the same script)
#
#  1. shellcheck on every shell script (skipped locally if shellcheck is missing)
#  2. every pack's own node:test suites
#  3. install matrix: each pack alone + everything together, then:
#       no unrendered {{PLACEHOLDERS}}, the three instruction files identical,
#       .claude/settings.json valid, `make help` works, .kit/kit.json lists the packs
#  4. update semantics: a no-op update changes nothing; a locally edited kit file is kept
#     and the new version is written as <file>.kit-new; project text in CLAUDE.md survives
#  5. `kit add` pulls in dependencies
#  6. privacy scan: no email addresses, GitHub Project IDs or private terms in shipped content
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
KIT="$ROOT/bin/kit"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/dev-kit-test.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT

pass=0; fail=0
ok()  { pass=$((pass + 1)); printf '  ✅ %s\n' "$*"; }
bad() { fail=$((fail + 1)); printf '  ❌ %s\n' "$*"; }
check() { local msg="$1"; shift; if "$@" >/dev/null 2>&1; then ok "$msg"; else bad "$msg"; fi; }

export GIT_AUTHOR_NAME=test GIT_AUTHOR_EMAIL=test@example.com
export GIT_COMMITTER_NAME=test GIT_COMMITTER_EMAIL=test@example.com

echo "▶ shellcheck"
mapfile -t shells < <(
  { echo "$KIT"; echo "$ROOT/tests/run.sh"
    find "$ROOT/packs" -type f \( -name '*.sh' -o -path '*/.githooks/*' \) ; } | sort -u)
if command -v shellcheck >/dev/null 2>&1; then
  for f in "${shells[@]}"; do
    if out="$(shellcheck -x "$f" 2>&1)"; then ok "shellcheck ${f#"$ROOT"/}"
    else bad "shellcheck ${f#"$ROOT"/}"; printf '%s\n' "$out" | sed 's/^/      /'; fi
  done
else
  echo "  (shellcheck not installed — syntax check only)"
  for f in "${shells[@]}"; do
    if head -1 "$f" | grep -q bash; then check "bash -n ${f#"$ROOT"/}" bash -n "$f"
    else check "sh -n ${f#"$ROOT"/}" sh -n "$f"; fi
  done
fi

echo "▶ pack unit tests"
mapfile -t node_tests < <(find "$ROOT/packs" -name '*.test.mjs' | sort)
if ((${#node_tests[@]})); then
  if node --test "${node_tests[@]}" > "$WORK/node-test.log" 2>&1; then ok "node --test (${#node_tests[@]} files)"
  else bad "node --test"; tail -40 "$WORK/node-test.log"; fi
fi

assert_project() { # assert_project <dir> <label>
  local d="$1" label="$2" left
  left="$(grep -rIl --exclude-dir=.git -E '\{\{[A-Z_]+\}\}' "$d" || true)"
  if [[ -z "$left" ]]; then ok "$label: placeholders rendered"; else bad "$label: unrendered placeholders in ${left//$d\//}"; fi
  check "$label: copilot-instructions == CLAUDE.md" cmp "$d/CLAUDE.md" "$d/.github/copilot-instructions.md"
  check "$label: AGENTS.md == CLAUDE.md" cmp "$d/CLAUDE.md" "$d/AGENTS.md"
  check "$label: settings.json is valid JSON" jq -e . "$d/.claude/settings.json"
  check "$label: make help" make -C "$d" help
  check "$label: git hooks active" test "$(git -C "$d" config core.hooksPath)" = .githooks
  local f
  while IFS= read -r f; do check "$label: $f is valid JSON" jq -e . "$d/$f"; done \
    < <(cd "$d" && find . -name '*.json' -not -path './.git/*' | sed 's|^\./||')
}

echo "▶ install matrix"
mapfile -t packs < <(for f in "$ROOT"/packs/*/pack.json; do jq -r .name "$f"; done)
for p in "${packs[@]}"; do
  d="$WORK/only-$p"
  if "$KIT" init "$d" --name "Test App" --repo test-owner/test-app --packs "$p" > "$WORK/init-$p.log" 2>&1; then
    ok "init --packs $p"; assert_project "$d" "$p"
  else bad "init --packs $p"; cat "$WORK/init-$p.log"; fi
done
all="$(IFS=,; echo "${packs[*]}")"
d="$WORK/all"
if "$KIT" init "$d" --name "Test App" --repo test-owner/test-app --packs "$all" > "$WORK/init-all.log" 2>&1; then
  ok "init --packs $all"; assert_project "$d" "all"
else bad "init all packs"; cat "$WORK/init-all.log"; fi

echo "▶ update semantics"
(
  cd "$d"
  git add -A && git commit -qm "initial"
  "$KIT" update > "$WORK/update1.log" 2>&1
)
check "no-op update leaves the tree clean" test -z "$(git -C "$d" status --porcelain)"
echo "- project rule: keep me" >> "$d/CLAUDE.md"
echo "# local edit" >> "$d/make/core.mk"
cp "$d/make/core.mk" "$WORK/core.mk.edited"
"$KIT" update --project "$d" > "$WORK/update2.log" 2>&1 || true
check "project text in CLAUDE.md survives update" grep -q 'project rule: keep me' "$d/CLAUDE.md"
check "project text is propagated to AGENTS.md" grep -q 'project rule: keep me' "$d/AGENTS.md"
check "locally edited kit file is kept" cmp "$d/make/core.mk" "$WORK/core.mk.edited"
# The edited file equals the kit version + a line, so the kit version differs → .kit-new expected
# only when the kit ships a change. Simulate one by forgetting the recorded checksum.
jq '.files["make/core.mk"].sha = "stale"' "$d/.kit/kit.json" > "$d/.kit/kit.json.tmp" && mv "$d/.kit/kit.json.tmp" "$d/.kit/kit.json"
"$KIT" update --project "$d" > "$WORK/update3.log" 2>&1 || true
check "changed kit file with local edits → .kit-new" test -f "$d/make/core.mk.kit-new"

echo "▶ kit add"
d="$WORK/add"
"$KIT" init "$d" --name "Add Test" --repo test-owner/add-test > /dev/null 2>&1
last="${packs[-1]}"
if "$KIT" add "$last" --project "$d" > "$WORK/add.log" 2>&1; then
  ok "kit add $last"
  for dep in $(jq -r '.requires[]?' "$ROOT/packs/$last/pack.json"); do
    # shellcheck disable=SC2016 # $p is a jq variable
    check "kit add pulled dependency $dep" jq -e --arg p "$dep" '.packs | index($p)' "$d/.kit/kit.json"
  done
  assert_project "$d" "add"
else bad "kit add $last"; cat "$WORK/add.log"; fi

echo "▶ init options"
d="$WORK/hubopt"
if "$KIT" init "$d" --name "Hub Opt" --repo test-owner/hub-opt --hub artifact > /dev/null 2>&1; then
  check "--hub artifact recorded" test "$(jq -r .vars.HUB_TARGET "$d/.kit/kit.json")" = artifact
else bad "init --hub artifact"; fi
rejects_bad_hub() { ! "$KIT" init "$WORK/hubbad" --name X --repo a/b --hub ftp; }
check "--hub rejects unknown targets" rejects_bad_hub

echo "▶ privacy scan"
scan_paths=("$ROOT/packs" "$ROOT/docs" "$ROOT/README.md" "$ROOT/bin")
emails="$(grep -rnoIE '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}' "${scan_paths[@]}" \
  | grep -vE '@(example\.(com|org)|anthropic\.com|users\.noreply\.github\.com)' || true)"
if [[ -z "$emails" ]]; then ok "no real email addresses"; else bad "email addresses found:"; echo "$emails"; fi
ids="$(grep -rnoIE 'PVT(SSF)?_[A-Za-z0-9_-]{8,}' "${scan_paths[@]}" || true)"
if [[ -z "$ids" ]]; then ok "no GitHub Project node IDs"; else bad "project IDs found:"; echo "$ids"; fi
# Extra private terms (product names, hostnames …) can be listed one per line in a
# git-ignored .privacy-terms file; CI can provide it from a secret.
if [[ -f "$ROOT/.privacy-terms" ]]; then
  hits="$(grep -rniIF -f "$ROOT/.privacy-terms" "${scan_paths[@]}" || true)"
  if [[ -z "$hits" ]]; then ok "no private terms (.privacy-terms)"; else bad "private terms found:"; echo "$hits"; fi
fi

echo ""
echo "passed: $pass   failed: $fail"
((fail == 0))
