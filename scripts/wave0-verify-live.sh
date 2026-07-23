#!/usr/bin/env bash
# Run Wave 0 live probe (institution ids as args, default 3 4).
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
cd "$IMIS_ROOT"
exec node "$IMIS_ROOT/scripts/test-wave0-exam-perf-live.js" "$@"
