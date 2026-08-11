#!/bin/sh
# Add OpenAI OCR key to production .env (run on VPS as root).
# Usage: OPENAI_API_KEY='sk-...' sh scripts/vps-set-openai-env.sh
set -eu
ENV=/var/www/imis/.env
KEY="${OPENAI_API_KEY:-}"
if [ -z "$KEY" ]; then
  echo "Usage: OPENAI_API_KEY='sk-your-key' sh $0"
  exit 1
fi
grep -v '^OPENAI_API_KEY=' "$ENV" | grep -v '^OCR_PROVIDER=' | grep -v '^EXAM_OPENAI_MODEL=' > "${ENV}.tmp" || true
mv "${ENV}.tmp" "$ENV"
printf '\n# OpenAI OCR (added %s)\nOPENAI_API_KEY=%s\nOCR_PROVIDER=openai\nEXAM_OPENAI_MODEL=gpt-4o-mini\n' "$(date -Iseconds)" "$KEY" >> "$ENV"
chmod 600 "$ENV"
cd /var/www/imis
docker compose -f docker-compose.prod.yml up -d --no-recreate app 2>/dev/null || docker restart imis_app
sleep 12
docker exec imis_app node -e 'const g=require("./src/services/ocr/cloudOcrProvider");console.log(JSON.stringify(g.getOcrProviderInfo()))'
echo "Done. OPENAI configured (key not printed)."
