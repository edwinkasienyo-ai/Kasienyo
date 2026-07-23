#!/usr/bin/env bash
# Copy updated messaging-related src into imis_app (optional; run before merge-messaging-env).
set -euo pipefail
cd "${IMIS_ROOT:-/var/www/imis}"
for f in src/services/otpService.js src/app.js src/server.js; do
  if [[ -f "$f" ]]; then
    docker cp "$f" "imis_app:/app/$f"
  fi
done
docker exec -u root imis_app chown -R imis:imis /app/src 2>/dev/null || true
echo "[apply-messaging-backend] src synced into container"
