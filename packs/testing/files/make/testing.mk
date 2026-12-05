# dev-kit testing targets — managed by dev-kit (`kit update` replaces this file).

.PHONY: qa-docs-check qa-docs-test qa-next-id

qa-docs-check: ## Check QA module docs against the registry (sections, ownership, Gherkin mirror, IDs)
	@node scripts/kit/testing-qa-docs-check.mjs

qa-docs-test: ## Run the QA docs checker's own tests
	@node --test scripts/kit/testing-qa-docs-check.test.mjs

qa-next-id: ## Next free scenario ID across branches: make qa-next-id module=<id> type=BE|FE|E2E
	@if [ -z "$(module)" ] || [ -z "$(type)" ]; then echo "usage: make qa-next-id module=<id> type=BE|FE|E2E"; exit 1; fi
	@git fetch -q origin 2>/dev/null || echo "⚠️  git fetch failed — scanning local refs only" >&2
	@node scripts/kit/testing-qa-docs-check.mjs --next-id "$(module)" "$(type)"
