#!/usr/bin/env bash
# 7-day stability gate tracker — run daily via cron or manually.
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
LOG="/var/log/imis_stability_gate.log"
STAMP="$(date '+%Y-%m-%d %H:%M:%S %Z')"

cd "$APP_DIR" 2>/dev/null || { echo "[$STAMP] FAIL app dir missing" | tee -a "$LOG"; exit 1; }

RESTARTS="$(pm2 jlist 2>/dev/null | node -e "
const d=JSON.parse(require('fs').readFileSync(0,'utf8'));
const imis=Array.isArray(d)?d.filter(p=>p.name==='imis'):[];
const total=imis.reduce((s,p)=>s+(p.pm2_env?.restart_time||0),0);
const uptimeMin=Math.min(...imis.map(p=>p.pm2_env?.pm_uptime||0).filter(Boolean))/60000;
console.log(total+'|'+Math.floor(uptimeMin));
" 2>/dev/null || echo "0|0")"

TOTAL_RESTARTS="${RESTARTS%%|*}"
MIN_UPTIME="${RESTARTS##*|}"

REDIS_OK="no"
grep -q '\[redis\] connected' logs/imis.out.log 2>/dev/null && REDIS_OK="yes"
redis-cli ping 2>/dev/null | grep -q PONG && REDIS_SVC="yes" || REDIS_SVC="no"

HEALTH="fail"
curl -sfL --max-time 15 -H "X-Forwarded-Proto: https" http://127.0.0.1:5002/api/health >/dev/null 2>&1 && HEALTH="ok"

MEM="$(free -m | awk '/Mem:/ {printf "%.0f%% used", $3/$2*100}')"
LOAD="$(awk '{print $1}' /proc/loadavg)"

LINE="[$STAMP] health=$HEALTH redis_app=$REDIS_OK redis_svc=$REDIS_SVC pm2_restarts=$TOTAL_RESTARTS min_uptime_min=$MIN_UPTIME mem=$MEM load=$LOAD"
echo "$LINE" | tee -a "$LOG"

# Gate: 7 days without unplanned restart — track baseline in /var/run/imis_restart_baseline
BASELINE_FILE="/var/run/imis_restart_baseline"
if [[ ! -f "$BASELINE_FILE" ]]; then
  echo "$TOTAL_RESTARTS" > "$BASELINE_FILE"
  echo "[$STAMP] Baseline restarts set to $TOTAL_RESTARTS — watch for 7 days" | tee -a "$LOG"
fi
BASELINE="$(cat "$BASELINE_FILE" 2>/dev/null || echo 0)"
DELTA=$((TOTAL_RESTARTS - BASELINE))
if [[ "$DELTA" -gt 0 ]]; then
  echo "[$STAMP] WARNING: $DELTA unplanned restart(s) since baseline" | tee -a "$LOG"
else
  echo "[$STAMP] Stability gate: no new restarts since baseline" | tee -a "$LOG"
fi
