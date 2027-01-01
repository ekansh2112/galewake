#!/bin/sh
# Searches every night after the Strait again and writes src/running/core/layouts.ts.
# Usage: scripts/tune-running.sh <results file> <seconds per night>
for sea in shallows ice ring; do for n in 1 2 3 4 5 6 7 8; do echo "$sea $n"; done; done |
  xargs -P 3 -L 1 sh -c 'node --no-warnings scripts/tune-running.ts "$0" "$1" '"$2" > "$1"
node --no-warnings scripts/tune-running.ts apply "$1"
