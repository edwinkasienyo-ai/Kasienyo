#!/usr/bin/env bash
# CPU throttling + merit PDF (Chromium + pdfkit fallback)
set -euo pipefail
cd /var/www/imis
sed -i 's/\r$//' "$0" 2>/dev/null || true

echo "[cpu-pdf] Install Chromium for full-layout merit PDFs (optional but recommended)..."
if ! command -v chromium-browser >/dev/null 2>&1 && ! command -v chromium >/dev/null 2>&1; then
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y chromium-browser 2>/dev/null \
    || DEBIAN_FRONTEND=noninteractive apt-get install -y chromium 2>/dev/null \
    || echo "[cpu-pdf] WARN: could not install chromium — pdfkit fallback will be used"
fi

CHROME=""
for c in /usr/bin/chromium-browser /usr/bin/chromium /snap/bin/chromium; do
  [[ -x "$c" ]] && CHROME="$c" && break
done

ENV_FILE=".env"
touch "$ENV_FILE"
grep -q '^SELF_HEALING_SCAN_MS=' "$ENV_FILE" \
  || echo 'SELF_HEALING_SCAN_MS=300000' >> "$ENV_FILE"
grep -q '^SECURITY_SSE_POLL_MS=' "$ENV_FILE" \
  || echo 'SECURITY_SSE_POLL_MS=60000' >> "$ENV_FILE"
grep -q '^DASHBOARD_LIVE_POLL_MS=' "$ENV_FILE" \
  || echo 'DASHBOARD_LIVE_POLL_MS=60000' >> "$ENV_FILE"

if [[ -n "$CHROME" ]]; then
  if grep -q '^CHROME_BIN=' "$ENV_FILE"; then
    sed -i "s|^CHROME_BIN=.*|CHROME_BIN=$CHROME|" "$ENV_FILE"
  else
    echo "CHROME_BIN=$CHROME" >> "$ENV_FILE"
  fi
  echo "[cpu-pdf] CHROME_BIN=$CHROME"
else
  echo "[cpu-pdf] No Chromium — merit PDFs use pdfkit fallback (simplified layout)"
fi

# Docker .env often has REDIS_URL=redis://redis:6379 — breaks PM2 native deploy
sed -i 's|^REDIS_URL=.*|REDIS_URL=|' "$ENV_FILE" 2>/dev/null || true
grep -q '^IIMS_REDIS_ENABLED=' "$ENV_FILE" \
  || echo 'IIMS_REDIS_ENABLED=0' >> "$ENV_FILE"
sed -i 's|^IIMS_REDIS_ENABLED=.*|IIMS_REDIS_ENABLED=0|' "$ENV_FILE"

echo "[cpu-pdf] REDIS_URL=$(grep '^REDIS_URL=' "$ENV_FILE" || echo 'REDIS_URL=(missing)')"

pm2 restart imis --update-env
sleep 5

echo "[cpu-pdf] Health:"
curl -sI https://www.theimis.com/api/health | head -3
echo "[cpu-pdf] CPU should drop within 2–3 min. Watch: pm2 monit"
echo "[cpu-pdf] Test merit PDF download in browser, then: pm2 logs imis --lines 30 | grep -i merit"
