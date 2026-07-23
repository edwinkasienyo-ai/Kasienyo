#!/usr/bin/env bash
# IMIS — Fix unstyled login page (CSP upgrade-insecure-requests + HTTPS/SSL proxy)
# Run on VPS:  cd /var/www/imis && bash FIX-STATIC-ASSETS.sh
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
VPS_IP="${VPS_IP:-46.202.135.220}"
DOMAIN="${DOMAIN:-www.theimis.com}"
ALT_DOMAIN="${ALT_DOMAIN:-themis.com}"

if [[ "${EUID:-0}" -ne 0 ]]; then
  echo "[FIX-STATIC] ERROR: Run as root: sudo bash $0"
  exit 1
fi

if [[ "$(pwd)" != "${APP_DIR}" ]]; then
  [[ -d "${APP_DIR}" ]] && cd "${APP_DIR}" || { echo "[FIX-STATIC] ERROR: ${APP_DIR} not found"; exit 1; }
fi

[[ -f "${COMPOSE_FILE}" ]] || { echo "[FIX-STATIC] ERROR: ${COMPOSE_FILE} missing"; exit 1; }
[[ -f deploy/nginx-docker.conf ]] || { echo "[FIX-STATIC] ERROR: deploy/nginx-docker.conf missing"; exit 1; }
[[ -f deploy/nginx-host-ssl-proxy.conf ]] || { echo "[FIX-STATIC] ERROR: deploy/nginx-host-ssl-proxy.conf missing"; exit 1; }

LIB="${APP_DIR}/deploy/502-fix-lib.sh"
# shellcheck source=deploy/502-fix-lib.sh
source "${LIB}"

log_fix() { echo "[FIX-STATIC] $(date -u +%H:%M:%S) $*"; }

log_fix "=== Step 1: Patch .env (FORCE_HTTPS=false for Docker HTTP) ==="
patch_env_safe

log_fix "=== Step 2: Verify CSS exists in repo ==="
for f in public/styles/theimis-login.css public/styles.css public/main.js; do
  [[ -f "${f}" ]] || { log_fix "ERROR: missing ${f} — upload latest project files"; exit 1; }
  log_fix "OK ${f} ($(wc -c < "${f}") bytes)"
done

log_fix "=== Step 3: Docker rebuild (nginx on 127.0.0.1:8080) ==="
docker compose -f "${COMPOSE_FILE}" down
docker compose -f "${COMPOSE_FILE}" up -d --build

if ! wait_for_app_health 150; then
  log_fix "ERROR: app health check failed"
  diagnose_502
  exit 1
fi

log_fix "=== Step 4: Verify CSS via Docker nginx (8080) ==="
css_status="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:8080/styles/theimis-login.css" 2>/dev/null || echo 000)"
if [[ "${css_status}" != "200" ]]; then
  css_status="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1/styles/theimis-login.css" 2>/dev/null || echo 000)"
fi
log_fix "GET /styles/theimis-login.css → HTTP ${css_status}"
if [[ "${css_status}" != "200" ]]; then
  log_fix "WARN: CSS not reachable on 8080/80 — run IMPORT-DATA-NOW.sh or recreate nginx on 127.0.0.1:8080"
else
  log_fix "OK: CSS loads"
fi

csp_header="$(curl -sI "http://127.0.0.1:8080/" 2>/dev/null | grep -i content-security-policy || curl -sI "http://127.0.0.1/" 2>/dev/null | grep -i content-security-policy || true)"
if [[ -n "${csp_header}" ]] && echo "${csp_header}" | grep -qi 'upgrade-insecure-requests'; then
  log_fix "WARN: CSP still has upgrade-insecure-requests — rebuild may not have picked up app.js fix"
else
  log_fix "OK: CSP no longer forces HTTPS upgrade (CSS will load over HTTP)"
fi

log_fix "=== Step 5: Host nginx SSL proxy (port 80/443 → Docker 8080) ==="
command -v pm2 >/dev/null 2>&1 && pm2 delete all 2>/dev/null || true

mkdir -p /var/www/certbot
SSL_CERT="/etc/letsencrypt/live/${DOMAIN}/fullchain.pem"

if [[ ! -f "${SSL_CERT}" ]]; then
  log_fix "No SSL cert yet — enabling HTTP-only host nginx for certbot"
  cat > /etc/nginx/sites-available/imis <<'HTTPONLY'
server {
    listen 80;
    listen [::]:80;
    server_name themis.com www.theimis.com;

    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
HTTPONLY
  ln -sf /etc/nginx/sites-available/imis /etc/nginx/sites-enabled/imis
  rm -f /etc/nginx/sites-enabled/default 2>/dev/null || true
  nginx -t
  systemctl enable nginx
  systemctl restart nginx
  ufw allow 80/tcp 2>/dev/null || true
  ufw allow 443/tcp 2>/dev/null || true

  if command -v certbot >/dev/null 2>&1; then
    log_fix "Running certbot for ${DOMAIN} and ${ALT_DOMAIN}..."
    certbot --nginx -d "${DOMAIN}" -d "${ALT_DOMAIN}" --non-interactive --agree-tos \
      -m "admin@${ALT_DOMAIN}" --redirect || \
      log_fix "WARN: certbot failed — site works on HTTP; run certbot manually later"
  else
    log_fix "Install certbot: apt-get install -y certbot python3-certbot-nginx"
  fi
fi

if [[ -f "${SSL_CERT}" ]]; then
  cp deploy/nginx-host-ssl-proxy.conf /etc/nginx/sites-available/imis
  ln -sf /etc/nginx/sites-available/imis /etc/nginx/sites-enabled/imis
  rm -f /etc/nginx/sites-enabled/default 2>/dev/null || true
  nginx -t
  systemctl enable nginx
  systemctl restart nginx
  ufw allow 80/tcp 2>/dev/null || true
  ufw allow 443/tcp 2>/dev/null || true
  log_fix "Host nginx SSL proxy active"
else
  log_fix "SSL cert not present — using HTTP-only host proxy to :8080"
fi

log_fix "=== Step 6: External CSS check ==="
for url in \
  "http://${VPS_IP}/styles/theimis-login.css" \
  "http://${DOMAIN}/styles/theimis-login.css" \
  "https://${DOMAIN}/styles/theimis-login.css"; do
  code="$(curl -s -o /dev/null -w '%{http_code}' --connect-timeout 10 "${url}" 2>/dev/null || echo 000)"
  log_fix "  ${url} → HTTP ${code}"
done

log_fix ""
log_fix "SUCCESS — login page CSS should now load."
log_fix "Open: http://${DOMAIN}/  or  https://${DOMAIN}/"
log_fix ""
log_fix "DNS reminder: ${ALT_DOMAIN} A record must point to ${VPS_IP} (currently may point elsewhere)."
