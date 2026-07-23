#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis

set_kv() {
  local k="$1" v="$2"
  if grep -q "^${k}=" .env 2>/dev/null; then
    sed -i "s|^${k}=.*|${k}=${v}|" .env
  else
    echo "${k}=${v}" >> .env
  fi
}

# Phone connects to private cloud www.theimis.com — IMIS sends via local relay on :8081
set_kv COMMS_SMS_RELAY_URL http://127.0.0.1:8081
set_kv COMMS_SMS_API_USER VWCO1G
set_kv COMMS_SMS_API_PASSWORD klybo3prjltawd
set_kv COMMS_SMS_DEVICE_ID FPzvJMak1dHePQrnygBYV
set_kv COMMS_SMS_SEND_PATH /api/3rdparty/v1/messages
set_kv COMMS_SMS_HEALTH_PATH /api/3rdparty/v1/devices
set_kv COMMS_SMS_MESSAGE_PREFIX "IMIS SYSTEM"
set_kv COMMS_SMS_SIM_SLOT 2
set_kv COMMS_SMS_PHONE +254725757767
set_kv COMMS_SMS_DAILY_LIMIT 0
set_kv COMMS_SMS_RATE_PER_MINUTE 30
set_kv COMMS_SMS_RELAY_PUBLIC_URL https://www.theimis.com/sms-relay

sed -i 's/\r$//' scripts/sync-comms-sms-credentials.js scripts/vps-test-sms-send.py 2>/dev/null || true
NODE_NO_WARNINGS=1 node scripts/sync-comms-sms-credentials.js
pm2 restart imis
sleep 5

echo '--- local relay health ---'
curl -sf http://127.0.0.1:8081/health | head -c 300 || echo relay_local_fail
echo
echo '--- relay devices ---'
curl -sf -u 'VWCO1G:klybo3prjltawd' http://127.0.0.1:8081/api/3rdparty/v1/devices | head -c 500 || echo devices_fail
echo
echo '--- env (masked) ---'
grep '^COMMS_SMS_' .env | sed 's/PASSWORD=.*/PASSWORD=***/'
