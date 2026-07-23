#!/usr/bin/env bash
# IMIS — Docker ONLY one-shot VPS repair. Run on Hostinger web terminal as root.
#   cd /var/www/imis && bash deploy/REMOTE-FIX-INLINE.sh
#
# Same as VPS-FIX-NOW.sh (kept for paste/upload compatibility).
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
if [[ -x "${APP_DIR}/VPS-FIX-NOW.sh" ]]; then
  exec bash "${APP_DIR}/VPS-FIX-NOW.sh" "$@"
fi

exec bash "$(dirname "$0")/../VPS-FIX-NOW.sh" "$@" 2>/dev/null || {
  echo "[REMOTE-FIX-INLINE] ERROR: VPS-FIX-NOW.sh not found in ${APP_DIR}"
  exit 1
}
