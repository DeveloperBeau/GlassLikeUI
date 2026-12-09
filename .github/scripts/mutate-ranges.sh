#!/usr/bin/env bash
# Prints the lines a change adds or edits in the library's TypeScript, as
# Stryker mutate ranges (path:start-end), comma-separated. Pure deletions add
# no range. Usage: mutate-ranges.sh <base-sha>
set -euo pipefail
base="$1"
git diff -U0 --diff-filter=AMR "$base"...HEAD -- 'src/lib/*.ts' 'scripts/*.ts' \
  | awk '
      /^\+\+\+ b\// { file = substr($0, 7); skip = (file == "src/lib/test-setup.ts" || file ~ /\.d\.ts$/); next }
      /^@@/ && !skip {
        split($3, n, ",")
        start = substr(n[1], 2) + 0
        count = (n[2] == "") ? 1 : n[2] + 0
        if (count > 0) printf "%s:%d-%d\n", file, start, start + count - 1
      }' \
  | paste -sd, -
