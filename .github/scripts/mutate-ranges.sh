#!/usr/bin/env bash
# Prints the lines a change adds or edits in the library's TypeScript, as
# Stryker mutate ranges (path:start-end), comma-separated. Pure deletions add
# no range. Usage: mutate-ranges.sh <base-sha>
#
# A base that is all zeros (a branch's first push) or missing from history
# falls back to the first parent of HEAD.
set -euo pipefail
base="${1:-}"
if [[ -z "$base" || "$base" =~ ^0+$ ]] || ! git cat-file -e "$base^{commit}" 2>/dev/null; then
  base="HEAD^1"
fi
# core.quotePath=false keeps non-ASCII names unquoted. git still appends a tab
# to a name with a space and quotes a name with a quote or control character,
# so both are stripped before use.
git -c core.quotePath=false diff -U0 --diff-filter=AMR "$base"...HEAD -- 'src/lib/*.ts' 'scripts/*.ts' \
  | awk '
      /^\+\+\+ / {
        file = substr($0, 5); sub(/\t$/, "", file)
        if (file ~ /^".*"$/) file = substr(file, 2, length(file) - 2)
        sub(/^b\//, "", file)
        skip = (file == "src/lib/test-setup.ts" || file ~ /\.d\.ts$/)
        next
      }
      /^@@/ && !skip {
        split($3, n, ",")
        start = substr(n[1], 2) + 0
        count = (n[2] == "") ? 1 : n[2] + 0
        if (count > 0) printf "%s:%d-%d\n", file, start, start + count - 1
      }' \
  | paste -sd, -
