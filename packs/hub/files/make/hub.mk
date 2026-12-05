# dev-kit hub targets — managed by dev-kit (`kit update` replaces this file).

.PHONY: hub-check hub-test hub-serve hub-status

HUB_PORT ?= 8008

hub-check: ## Check docs/hub/ (design parts, stamps, index rows, diagram specs, no remote loads, links)
	@node scripts/kit/hub-check.mjs

hub-test: ## Run the hub checker's own tests
	@node --test scripts/kit/hub-check.test.mjs

hub-status: ## Hub report: open proposals, stale or missing stamps, per-area counts
	@node scripts/kit/hub-check.mjs --status

hub-serve: ## Preview the hub on http://127.0.0.1:$(HUB_PORT)/ (HUB_PORT=8008)
	@if command -v python3 >/dev/null 2>&1; then \
	  echo "Hub preview: http://127.0.0.1:$(HUB_PORT)/  (Ctrl+C to stop)"; \
	  python3 -m http.server $(HUB_PORT) --bind 127.0.0.1 -d docs/hub; \
	else node scripts/kit/hub-serve.mjs $(HUB_PORT) docs/hub; fi
