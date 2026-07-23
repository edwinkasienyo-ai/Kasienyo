#!/usr/bin/env bash
# Legacy wrapper — use vps-fix-production-once.sh
if grep -q $'\r' "$0" 2>/dev/null; then sed -i 's/\r$//' "$0"; exec bash "$0" "$@"; fi
DIR="$(cd "$(dirname "$0")" && pwd)"
exec bash "$DIR/vps-fix-production-once.sh" "$@"
