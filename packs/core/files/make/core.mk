# dev-kit core targets — managed by dev-kit (`kit update` replaces this file).

.PHONY: help check test e2e instructions-sync kit-doctor

help: ## List make targets
	@grep -hE '^[a-zA-Z0-9_-]+:.*?## ' $(MAKEFILE_LIST) | sort -u \
	  | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-22s\033[0m %s\n", $$1, $$2}'

check: ## Lint + typecheck (CHECK_CMD) — run before every commit
	@if [ -z "$(CHECK_CMD)" ]; then echo "CHECK_CMD is not set — define it in Makefile or install a stack pack"; exit 1; fi
	$(CHECK_CMD)

test: ## Unit + integration tests (TEST_CMD)
	@if [ -z "$(TEST_CMD)" ]; then echo "TEST_CMD is not set — define it in Makefile or install a stack pack"; exit 1; fi
	$(TEST_CMD)

e2e: ## End-to-end tests (E2E_CMD)
	@if [ -z "$(E2E_CMD)" ]; then echo "E2E_CMD is not set — define it in Makefile or install a stack pack"; exit 1; fi
	$(E2E_CMD)

instructions-sync: ## Copy CLAUDE.md to .github/copilot-instructions.md and AGENTS.md
	@mkdir -p .github
	@cp CLAUDE.md .github/copilot-instructions.md && cp CLAUDE.md AGENTS.md
	@echo "✅ AI instruction files in sync"

kit-doctor: ## Check the dev-kit install (needs the kit checkout: KIT=../dev-kit)
	@$(or $(KIT),../dev-kit)/bin/kit doctor --project .
