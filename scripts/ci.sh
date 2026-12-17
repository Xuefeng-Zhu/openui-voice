#!/usr/bin/env bash
set -euo pipefail
errors=$(mktemp)
trap 'rm -f "$errors"' EXIT
check() {
  local code=0
  "$@" 2>"$errors" || code=$?
  if [[ -s "$errors" ]]; then
    cat "$errors" >&2
    return 1
  fi
  return "$code"
}
check npm ci
check npm run typecheck
check npm run build
check node_modules/.bin/tsc --strict --module nodenext --target es2022 --noEmit scripts/consumer.mts
check npm test
check npm run demo <<'TURNS'
second
two
skip
start cooking
confirm
check pantry
retry
add to shopping list
TURNS
