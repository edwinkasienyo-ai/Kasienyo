#!/usr/bin/env bash
# IMIS — Enable HTTPS (Let's Encrypt) for www.theimis.com + theimis.com
# Run on VPS:  cd /var/www/imis && bash ENABLE-HTTPS-NOW.sh
#
# Prerequisites: DNS A records for www.theimis.com and theimis.com -> VPS IP
# Result: host nginx on :80/:443, Docker nginx on 127.0.0.1:8080, FORCE_HTTPS=true
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
VPS_IP="${VPS_IP:-46.202.135.220}"
DOMAIN="${DOMAIN:-www.theimis.com}"
ALT_DOMAIN="${ALT_DOMAIN:-theimis.com}"
CERTBOT_EMAIL="${CERTBOT_EMAIL:-}"

if [[ "${EUID:-0}" -ne 0 ]]; then
  echo "[ENABLE-HTTPS] ERROR: Run as root: sudo bash $0"
  exit 1
fi

if [[ "$(pwd)" != "${APP_DIR}" ]]; then
  [[ -d "${APP_DIR}" ]] && cd "${APP_DIR}" || { echo "[ENABLE-HTTPS] ERROR: ${APP_DIR} not found"; exit 1; }
fi

[[ -f "${COMPOSE_FILE}" ]] || { echo "[ENABLE-HTTPS] ERROR: ${COMPOSE_FILE} missing"; exit 1; }
[[ -f deploy/nginx-docker.conf ]] || { echo "[ENABLE-HTTPS] ERROR: deploy/nginx-docker.conf missing"; exit 1; }
[[ -f deploy/nginx-host-ssl-proxy.conf ]] || { echo "[ENABLE-HTTPS] ERROR: deploy/nginx-host-ssl-proxy.conf missing"; exit 1; }

LIB="${APP_DIR}/deploy/502-fix-lib.sh"
if [[ -f "${LIB}" ]]; then
  # shellcheck source=deploy/502-fix-lib.sh
  source "${LIB}"
fi

log_https() { echo "[ENABLE-HTTPS] $(date -u +%H:%M:%S) $*"; }

wait_for_health_8080() {
  local max_wait="${1:-150}" elapsed=0 interval=5
  log_https "Waiting up to ${max_wait}s for http://127.0.0.1:8080/api/health ..."
  while [[ "${elapsed}" -lt "${max_wait}" ]]; do
    if curl -sf --connect-timeout 5 "http://127.0.0.1:8080/api/health" >/dev/null 2>&1; then
      log_https "Health OK on :8080 after ${elapsed}s"
      return 0
    fi
    sleep "${interval}"
    elapsed=$((elapsed + interval))
  done
  log_https "ERROR: health check failed on :8080"
  return 1
}

resolve_certbot_email() {
  local from_env=""
  if [[ -n "${CERTBOT_EMAIL}" ]]; then
    echo "${CERTBOT_EMAIL}"
    return 0
  fi
  if [[ -f .env ]]; then
    from_env="$(grep -E '^(CERTBOT_EMAIL|SMTP_FROM|EMAIL_FROM)=' .env 2>/dev/null | head -1 | cut -d= -f2- | tr -d ' \r"' || true)"
    if [[ -n "${from_env}" && "${from_env}" == *@* ]]; then
      echo "${from_env}"
      return 0
    fi
  fi
  echo "admin@theimis.com"
}

verify_dns() {
  local host ip ok=true
  log_https "=== Step 1: Verify DNS A records -> ${VPS_IP} ==="
  if ! command -v dig >/dev/null 2>&1; then
    apt-get update -qq
    apt-get install -y -qq dnsutils
  fi
  for host in "${DOMAIN}" "${ALT_DOMAIN}"; do
    ip="$(dig +short "${host}" A 2>/dev/null | grep -E '^[0-9.]+$' | tail -1 || true)"
    if [[ -z "${ip}" ]]; then
      log_https "WARN: ${host} has no A record yet"
      ok=false
    elif [[ "${ip}" != "${VPS_IP}" ]]; then
      log_https "WARN: ${host} -> ${ip} (expected ${VPS_IP})"
      ok=false
    else
      log_https "OK: ${host} -> ${ip}"
    fi
  done
  if [[ "${ok}" != "true" ]]; then
    log_https ""
    log_https "DNS not ready. In Hostinger DNS panel set:"
    log_https "  A  @    -> ${VPS_IP}   (theimis.com)"
    log_https "  A  www  -> ${VPS_IP}   (www.theimis.com)"
    log_https "Wait 5-30 minutes, then re-run this script."
    exit 1
  fi
}

install_packages() {
  log_https "=== Step 2: Install nginx + certbot (if missing) ==="
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nginx certbot python3-certbot-nginx curl dnsutils
  mkdir -p /var/www/certbot
}

move_docker_to_8080() {
  log_https "=== Step 3: Move Docker nginx to 127.0.0.1:8080 (free port 80/443) ==="
  if [[ -f .env ]]; then
    if grep -q '^NGINX_PORT_BIND=' .env; then
      sed -i 's|^NGINX_PORT_BIND=.*|NGINX_PORT_BIND=127.0.0.1:8080:80|' .env
    else
      echo 'NGINX_PORT_BIND=127.0.0.1:8080:80' >> .env
    fi
  fi
  if grep -qE '"80:80"|127\.0\.0\.1:8080:80' "${COMPOSE_FILE}" && ! grep -q 'NGINX_PORT_BIND' "${COMPOSE_FILE}"; then
    sed -i 's|"80:80"|"127.0.0.1:8080:80"|g; s|0.0.0.0:8080:80|127.0.0.1:8080:80|g' "${COMPOSE_FILE}"
    log_https "Patched ${COMPOSE_FILE} -> 127.0.0.1:8080:80 (legacy)"
  else
    log_https "Using NGINX_PORT_BIND=127.0.0.1:8080:80 in .env"
  fi

  command -v pm2 >/dev/null 2>&1 && pm2 delete all 2>/dev/null || true

  if [[ -f "${LIB}" ]]; then
    patch_env_safe || true
  elif [[ ! -f .env && -f .env.docker.example ]]; then
    cp .env.docker.example .env
    chmod 600 .env
  fi

  docker compose -f "${COMPOSE_FILE}" down
  docker compose -f "${COMPOSE_FILE}" up -d --build

  if ! wait_for_health_8080 150; then
    log_https "ERROR: Docker stack not healthy on :8080"
    docker compose -f "${COMPOSE_FILE}" logs app --tail 40 || true
    docker compose -f "${COMPOSE_FILE}" logs nginx --tail 20 || true
    exit 1
  fi
}

clean_nginx_sites() {
  log_https "Removing stale nginx site configs (broken SSL refs before cert exists) ..."
  rm -f /etc/nginx/sites-enabled/* 2>/dev/null || true
  rm -f /etc/nginx/sites-enabled/default 2>/dev/null || true
  # certbot --nginx sometimes leaves a broken ssl snippet
  find /etc/nginx/sites-enabled /etc/nginx/sites-available -maxdepth 1 -type f \
    \( -name '*-le-ssl.conf' -o -name 'default' \) -delete 2>/dev/null || true
}

write_http_only_nginx() {
  log_https "=== Step 4: HTTP-only host nginx (ACME + proxy to Docker :8080) ==="
  clean_nginx_sites
  cat > /etc/nginx/sites-available/imis <<'HTTPONLY'
server {
    listen 80;
    listen [::]:80;
    server_name theimis.com www.theimis.com;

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
}

obtain_ssl_cert() {
  local email ssl_cert
  email="$(resolve_certbot_email)"
  ssl_cert="/etc/letsencrypt/live/${DOMAIN}/fullchain.pem"
  log_https "=== Step 5: Let's Encrypt certificate (email: ${email}) ==="

  if [[ -f "${ssl_cert}" ]]; then
    log_https "Certificate already exists at ${ssl_cert}"
    return 0
  fi

  log_https "Running certbot for ${DOMAIN} and ${ALT_DOMAIN} ..."
  certbot --nginx \
    -d "${DOMAIN}" \
    -d "${ALT_DOMAIN}" \
    --non-interactive \
    --agree-tos \
    -m "${email}" \
    --redirect || {
      log_https "certbot --nginx failed, trying webroot ..."
      certbot certonly --webroot \
        -w /var/www/certbot \
        -d "${DOMAIN}" \
        -d "${ALT_DOMAIN}" \
        --non-interactive \
        --agree-tos \
        -m "${email}" || {
          log_https "ERROR: certbot failed. Check DNS and port 80 reachability."
          exit 1
        }
    }

  [[ -f "${ssl_cert}" ]] || { log_https "ERROR: cert not found after certbot"; exit 1; }
  log_https "Certificate obtained: ${ssl_cert}"
}

install_ssl_nginx() {
  local ssl_cert="/etc/letsencrypt/live/${DOMAIN}/fullchain.pem"
  log_https "=== Step 6: Install host nginx SSL proxy config ==="
  [[ -f "${ssl_cert}" ]] || { log_https "ERROR: ${ssl_cert} missing - cannot enable SSL nginx"; exit 1; }
  clean_nginx_sites
  cp deploy/nginx-host-ssl-proxy.conf /etc/nginx/sites-available/imis
  ln -sf /etc/nginx/sites-available/imis /etc/nginx/sites-enabled/imis
  rm -f /etc/nginx/sites-enabled/default 2>/dev/null || true
  nginx -t
  systemctl enable nginx
  systemctl restart nginx
  log_https "Host nginx SSL proxy active on :443"
}

enable_force_https() {
  log_https "=== Step 7: Set FORCE_HTTPS=true and rebuild app ==="
  [[ -f .env ]] || { log_https "ERROR: .env missing"; exit 1; }

  if grep -q '^FORCE_HTTPS=' .env; then
    sed -i 's|^FORCE_HTTPS=.*|FORCE_HTTPS=true|' .env
  else
    echo 'FORCE_HTTPS=true' >> .env
  fi

  if grep -q '^FRONTEND_ORIGIN=' .env; then
    sed -i "s|^FRONTEND_ORIGIN=.*|FRONTEND_ORIGIN=https://${DOMAIN}|" .env
  else
    echo "FRONTEND_ORIGIN=https://${DOMAIN}" >> .env
  fi

  grep -q '^USE_HOST_SSL=' .env && sed -i 's|^USE_HOST_SSL=.*|USE_HOST_SSL=1|' .env || echo 'USE_HOST_SSL=1' >> .env
  chmod 600 .env

  if grep -q 'FORCE_HTTPS: "false"' "${COMPOSE_FILE}"; then
    sed -i 's|FORCE_HTTPS: "false"|FORCE_HTTPS: "${FORCE_HTTPS:-false}"|' "${COMPOSE_FILE}"
  fi

  docker compose -f "${COMPOSE_FILE}" up -d --build --force-recreate app
  wait_for_health_8080 120 || true
}

setup_cert_renewal() {
  log_https "=== Step 8: Certbot auto-renewal ==="
  systemctl enable certbot.timer 2>/dev/null || true
  systemctl start certbot.timer 2>/dev/null || true
  if ! systemctl is-active certbot.timer >/dev/null 2>&1; then
    log_https "Installing cron fallback for certbot renew"
    (crontab -l 2>/dev/null | grep -v certbot; echo "0 3 * * * certbot renew --quiet --deploy-hook 'systemctl reload nginx'") | crontab -
  fi
  certbot renew --dry-run 2>/dev/null && log_https "OK: certbot renew dry-run passed" || \
    log_https "WARN: certbot dry-run failed (cert may still work until expiry)"
}

verify_https() {
  local code css_code csp_line
  log_https "=== Step 9: Verify HTTPS + HTTP redirect ==="

  code="$(curl -s -o /dev/null -w '%{http_code}' --connect-timeout 15 "https://${DOMAIN}/" 2>/dev/null || echo 000)"
  log_https "GET https://${DOMAIN}/ -> HTTP ${code}"
  [[ "${code}" == "200" ]] || { log_https "ERROR: HTTPS homepage not 200"; exit 1; }

  css_code="$(curl -s -o /dev/null -w '%{http_code}' --connect-timeout 15 "https://${DOMAIN}/styles/theimis-login.css" 2>/dev/null || echo 000)"
  log_https "GET https://${DOMAIN}/styles/theimis-login.css -> HTTP ${css_code}"
  [[ "${css_code}" == "200" ]] || { log_https "ERROR: CSS not loading over HTTPS"; exit 1; }

  code="$(curl -s -o /dev/null -w '%{http_code}' --connect-timeout 15 -L "http://${DOMAIN}/" 2>/dev/null || echo 000)"
  log_https "GET http://${DOMAIN}/ (follow redirect) -> HTTP ${code}"

  csp_line="$(curl -sI "https://${DOMAIN}/" 2>/dev/null | grep -i content-security-policy || true)"
  if echo "${csp_line}" | grep -qi 'upgrade-insecure-requests'; then
    log_https "OK: CSP includes upgrade-insecure-requests (HTTPS enforced in browser)"
  else
    log_https "NOTE: CSP upgrade-insecure-requests not detected (may be OK if FORCE_HTTPS just applied)"
  fi

  log_https ""
  log_https "SUCCESS - HTTPS is live."
  log_https "Open: https://${DOMAIN}/"
  log_https "Chrome should show padlock (Secure), not Not secure."
  log_https ""
  log_https "Listeners:"
  ss -tlnp 2>/dev/null | grep -E ':(80|443|8080)\b' || true
  log_https ""
  log_https "Next step (recommended): bash OPTIMIZE-SPEED-NOW.sh"
  log_https "  Fixes Redis cache, nginx gzip, 7-day static asset caching."
}

# --- main ---
log_https "=== IMIS HTTPS setup (${DOMAIN} + ${ALT_DOMAIN}) ==="
verify_dns
install_packages
move_docker_to_8080
write_http_only_nginx
obtain_ssl_cert
install_ssl_nginx
enable_force_https
setup_cert_renewal
verify_https
