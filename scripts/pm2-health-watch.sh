#!/usr/bin/env bash
# PM2 health watch — restart if memory high or process down. Cron: */5 * * * *
set -euo pipefail

APP_NAME="${APP_NAME:-imis}"
PORT="${PORT:-5002}"
MAX_MEM_MB="${MAX_MEM_MB:-1400}"

if ! pm2 pid "${APP_NAME}" >/dev/null 2>&1; then
  echo "[health-watch] ${APP_NAME} not running — starting"
  pm2 start ecosystem.config.js --env production || pm2 restart "${APP_NAME}"
  exit 0
fi

MEM=$(pm2 jlist 2>/dev/null | node -e "
const d=JSON.parse(require('fs').readFileSync(0,'utf8'));
const a=d.find(x=>x.name==='${APP_NAME}');
console.log(a?.monit?.memory ? Math.round(a.monit.memory/1024/1024) : 0);
" 2>/dev/null || echo 0)

if [[ "${MEM}" -gt "${MAX_MEM_MB}" ]]; then
  echo "[health-watch] Memory ${MEM}MB > ${MAX_MEM_MB}MB — restarting"
  pm2 restart "${APP_NAME}"
fi

if ! curl -sf --max-time 10 "http://127.0.0.1:${PORT}/api/health" >/dev/null; then
  echo "[health-watch] /api/health failed — restarting"
  pm2 restart "${APP_NAME}"
fi
