# dev-kit workflow targets — managed by dev-kit (`kit update` replaces this file).
# Scripts: scripts/kit/workflow-board.sh, workflow-worktree.sh, workflow-repo.sh (need gh + jq).

WF_BOARD    := bash scripts/kit/workflow-board.sh
WF_WORKTREE := bash scripts/kit/workflow-worktree.sh
WF_REPO     := bash scripts/kit/workflow-repo.sh

# Housekeeping steps `make cleanup` / `make cleanup-apply` run. Other packs append theirs with +=.
KIT_CLEANUP_DRY   += worktree-sync board-sync
KIT_CLEANUP_APPLY += worktree-sync-apply board-sync-apply

.PHONY: repo-setup worktree worktree-sync worktree-sync-apply board-setup board-status board-sync board-sync-apply cleanup cleanup-apply

worktree: ## One worktree per issue: name=<issue>-<slug> [type=feature|fix|docs|refactor|chore|enhancement|test]
	@if [ -z "$(name)" ]; then echo "usage: make worktree name=<issue>-<slug> [type=fix]"; exit 1; fi
	@$(WF_WORKTREE) create "$(name)" "$(type)"

worktree-sync: ## List worktrees whose PR merged and tree is clean — removable (dry run)
	@$(WF_WORKTREE) sync

worktree-sync-apply: ## Remove merged, clean worktrees and their local branches
	@$(WF_WORKTREE) sync --apply

repo-setup: ## Create the GitHub repository, push the first commit, protect the default branch (dry run; apply=1 [visibility=public] [reviews=<n>])
	@$(WF_REPO) setup $(if $(apply),--apply,) $(if $(visibility),--visibility $(visibility),) $(if $(reviews),--reviews $(reviews),)

board-setup: ## Create/verify the GitHub Project board, its 10 lifecycle statuses and the labels [force=1]
	@$(WF_BOARD) setup $(if $(force),--force,)

board-status: ## Show an issue's card status (issue=<N>), or move it (issue=<N> status="<Status>" [decided=1 to leave Design])
	@if [ -z "$(issue)" ]; then echo 'usage: make board-status issue=<N> [status="QA Scenarios"] [decided=1]'; exit 1; fi
	@if [ -z "$(status)" ]; then $(WF_BOARD) status "$(issue)"; else $(WF_BOARD) set-status "$(issue)" "$(status)" $(if $(decided),--decided,); fi

board-sync: ## List closed issues whose card is not Manual QA/Done, and parents whose children are done (dry run)
	@$(WF_BOARD) sync

board-sync-apply: ## Move those cards to Manual QA (never Done; never out of Design)
	@$(WF_BOARD) sync --apply

cleanup: ## Run every housekeeping dry run (worktree-sync, board-sync, …)
	@rc=0; for t in $(KIT_CLEANUP_DRY); do echo "=== make $$t"; $(MAKE) --no-print-directory $$t || rc=1; echo; done; exit $$rc

cleanup-apply: ## Run every housekeeping step for real; each runs even if an earlier one failed
	@rc=0; for t in $(KIT_CLEANUP_APPLY); do echo "=== make $$t"; $(MAKE) --no-print-directory $$t || rc=1; echo; done; exit $$rc
