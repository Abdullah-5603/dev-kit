# dev-kit guards targets — managed by dev-kit (`kit update` replaces this file).

.PHONY: guards-test

guards-test: ## Run the guard hooks' tests (tool guardian + secret scanner, Claude Code + Copilot)
	@node --test scripts/kit/guards-*.test.mjs
