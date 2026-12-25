#!/usr/bin/env bash
# Writes docs/command-reference.md from the command registry and the guided labs.
set -euo pipefail
cd "$(dirname "$0")/.."
COMMAND_REFERENCE_WRITE=1 npx vitest run src/tests/commandReference.test.ts
