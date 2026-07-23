#!/usr/bin/env bash
# v177 — temporary OTP off (exam period) + composite marks save fix (PP1/PP2 isolation)
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
cd "$IMIS_ROOT"

echo "[IMIS] v177 composite marks + OTP bypass deploy"

set_env_kv() {
  local key="$1"
  local val="$2"
  local envfile="${IMIS_ROOT}/.env"
  touch "$envfile"
  if grep -q "^${key}=" "$envfile" 2>/dev/null; then
    sed -i "s|^${key}=.*|${key}=${val}|" "$envfile"
  else
    echo "${key}=${val}" >> "$envfile"
  fi
}

echo "=== Temporarily disable login OTP (system-wide) ==="
set_env_kv IMIS_OTP_DISABLED 1
set_env_kv IMIS_LOGIN_REQUIRE_OTP false
grep -E '^IMIS_OTP_DISABLED=|^IMIS_LOGIN_REQUIRE_OTP=' "$IMIS_ROOT/.env" || true

if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  sed -i 's/\r$//' scripts/sync-public-into-docker-on-vps.sh 2>/dev/null || true
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi

if command -v pm2 >/dev/null 2>&1; then
  echo "=== PM2 restart ==="
  pm2 restart imis --update-env || pm2 restart all --update-env || true
  pm2 save || true
  pm2 status imis 2>/dev/null | head -8 || pm2 list | head -12
else
  echo "[WARN] pm2 not found"
fi

if docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  echo "=== Docker restart ==="
  docker restart "$CONTAINER" || true
  sleep 10
fi

curl -fsS -m 10 http://127.0.0.1:5002/api/health && echo " [PM2 health OK]" || echo "[WARN] PM2 health failed"
echo "[IMIS] v177 deploy complete — OTP disabled until IMIS_OTP_DISABLED is removed."
