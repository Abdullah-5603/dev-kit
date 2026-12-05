# dev-kit db-safety targets — managed by dev-kit (`kit update` replaces this file).

.PHONY: db-safety-test

db-safety-test: ## Test the destructive-database guard (Claude Code hook + Copilot twin)
	@node --test scripts/kit/db-safety-guard.test.mjs
