# {{PROJECT_NAME}} — Makefile
#
# This file belongs to the project (dev-kit installs it once and never touches it again).
# Kit targets live in make/*.mk and are updated by `kit update`.
#
# The three commands every pack relies on. Set them for your stack
# (a stack pack sets them for you in make/stack.mk):
#   CHECK_CMD  — lint + typecheck, fast, run before every commit
#   TEST_CMD   — unit + integration tests
#   E2E_CMD    — end-to-end tests
CHECK_CMD ?=
TEST_CMD  ?=
E2E_CMD   ?=

.DEFAULT_GOAL := help
-include make/*.mk

# ---- project targets below -------------------------------------------------
