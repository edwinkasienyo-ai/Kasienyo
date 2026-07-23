#!/usr/bin/env bash
# Run Wave 0 exam performance verify from any directory on VPS.
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
cd "$IMIS_ROOT"
exec node "$IMIS_ROOT/scripts/vps-verify-exam-perf-v220.js" "$@"
