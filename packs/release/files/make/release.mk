# dev-kit release targets — managed by dev-kit (`kit update` replaces this file).
# None of these targets pushes anything: each prints the push command for a human to run.
#   make release-branch version=X.Y.Z   cut release/vX.Y.Z from origin/{{DEFAULT_BRANCH}}
#   make release-bump   version=X.Y.Z   set X.Y.Z in every manifest (dry=1 to preview)
#   make release-tag    version=X.Y.Z   annotated tag on the release branch head (asks first;
#                                       confirm=1 only after a human confirmed the GO)
#   make release-changelog              commits since the last tag, grouped by type
#   make release-pending                Pending rows of the Release Ops Ledger

.PHONY: release-branch release-bump release-tag release-changelog release-pending

RELEASE_LEDGER ?= docs/release/RELEASE_OPS_LEDGER.md

release-branch: ## Cut release/vX.Y.Z from origin/{{DEFAULT_BRANCH}} (version=X.Y.Z; does not push)
	@v="$(version)"; v="$${v#v}"; \
	if [ -z "$$v" ]; then echo "usage: make release-branch version=X.Y.Z"; exit 1; fi; \
	if [ -n "$$(git status --porcelain)" ]; then echo "❌ Working tree is not clean — commit or stash first"; exit 1; fi; \
	if git rev-parse -q --verify "refs/heads/release/v$$v" >/dev/null; then echo "❌ release/v$$v already exists"; exit 1; fi; \
	git fetch -q origin {{DEFAULT_BRANCH}} --tags || exit 1; \
	sha="$$(git rev-parse origin/{{DEFAULT_BRANCH}})"; \
	echo "Release base: origin/{{DEFAULT_BRANCH}} @ $$(git rev-parse --short $$sha)"; \
	if command -v gh >/dev/null 2>&1; then \
	  echo "CI runs for that commit (all must be green before you continue):"; \
	  gh run list --repo {{GITHUB_REPO}} --commit "$$sha" --limit 10 || true; \
	fi; \
	git switch -c "release/v$$v" "$$sha" && \
	echo "✅ Created release/v$$v. Next: make release-bump version=$$v, commit, then push:" && \
	echo "   git push -u origin release/v$$v"

release-bump: ## Set the version in every manifest (version=X.Y.Z [dry=1])
	@if [ -z "$(version)" ]; then echo "usage: make release-bump version=X.Y.Z [dry=1]"; exit 1; fi
	@scripts/kit/release-bump.sh $(if $(dry),--dry-run) "$(version)"

release-tag: ## Annotated tag vX.Y.Z on the release/vX.Y.Z head (version=X.Y.Z [confirm=1]; does not push)
	@v="$(version)"; v="$${v#v}"; \
	if [ -z "$$v" ]; then echo "usage: make release-tag version=X.Y.Z"; exit 1; fi; \
	branch="$$(git rev-parse --abbrev-ref HEAD)"; \
	if [ "$$branch" != "release/v$$v" ]; then echo "❌ Tags come from release/v$$v only (current branch: $$branch)"; exit 1; fi; \
	if [ -n "$$(git status --porcelain)" ]; then echo "❌ Working tree is not clean — the tag must match a committed state"; exit 1; fi; \
	if git rev-parse -q --verify "refs/tags/v$$v" >/dev/null; then echo "❌ Tag v$$v already exists — never move a tag; release the next PATCH instead"; exit 1; fi; \
	scripts/kit/release-bump.sh --check "$$v" || { echo "❌ Manifests do not all hold $$v — run: make release-bump version=$$v"; exit 1; }; \
	if [ "$(confirm)" != 1 ]; then \
	  printf 'Has /pre-release-audit v%s returned GO, and is CI green on %s? [y/N] ' "$$v" "$$(git rev-parse --short HEAD)"; \
	  read -r ok || ok=; case "$$ok" in y|Y|yes) ;; *) echo "Stopped — nothing tagged."; exit 1 ;; esac; \
	fi; \
	git tag -a "v$$v" -m "Release v$$v" && \
	echo "✅ Tagged v$$v at $$(git rev-parse --short HEAD). Push it yourself when ready:" && \
	echo "   git push origin v$$v"

release-changelog: ## Commits since the last tag, grouped by conventional-commit type
	@last="$$(git describe --tags --abbrev=0 2>/dev/null || true)"; \
	range="$${last:+$$last..}HEAD"; \
	log="$$(git log --no-merges --format='- %s (%h)' "$$range")"; \
	echo "Changes in $$range"; \
	for t in feat fix perf refactor docs test chore ci build; do \
	  lines="$$(printf '%s\n' "$$log" | grep -E "^- $$t(\([^)]*\))?!?: " || true)"; \
	  if [ -n "$$lines" ]; then printf '\n### %s\n%s\n' "$$t" "$$lines"; fi; \
	done; \
	other="$$(printf '%s\n' "$$log" | grep -vE '^- (feat|fix|perf|refactor|docs|test|chore|ci|build)(\([^)]*\))?!?: ' | grep . || true)"; \
	if [ -n "$$other" ]; then printf '\n### other\n%s\n' "$$other"; fi; \
	breaking="$$(git log --no-merges --format='%h %s%n%b' "$$range" | grep -E '^[0-9a-f]+ [a-z]+(\([^)]*\))?!: |BREAKING CHANGE' || true)"; \
	if [ -n "$$breaking" ]; then printf '\n### breaking — needs a MAJOR bump\n%s\n' "$$breaking"; fi

release-pending: ## Pending rows of the Release Ops Ledger (copy them into the internal notes)
	@if [ ! -f "$(RELEASE_LEDGER)" ]; then echo "No $(RELEASE_LEDGER)"; exit 1; fi
	@awk '/^## Pending/{f=1; next} /^## /{f=0} f && /^\| P-/' "$(RELEASE_LEDGER)" | grep . || echo "No pending operator steps."
