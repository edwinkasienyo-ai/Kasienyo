#!/usr/bin/env bash
# =============================================================================
# PASTE-ON-VPS.sh — IMIS Docker fix bootstrap (no Windows upload needed)
#
# ON VPS (Hostinger web terminal as root), paste this ENTIRE file, then run:
#   bash PASTE-ON-VPS.sh
#
# Alternative heredoc (creates VPS-FIX-NOW.sh only):
#   cd /var/www/imis
#   cat > VPS-FIX-NOW.sh << 'ENDOFFILE'
#   ... copy body from deploy/REMOTE-FIX-INLINE.sh ...
#   ENDOFFILE
#   chmod +x VPS-FIX-NOW.sh && bash VPS-FIX-NOW.sh
# =============================================================================
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
mkdir -p "${APP_DIR}/deploy"
cd "${APP_DIR}"

log() { echo "[PASTE-ON-VPS] $*"; }

if [[ ! -f docker-compose.prod.yml ]]; then
  log "ERROR: ${APP_DIR}/docker-compose.prod.yml missing."
  log "Upload project files first, or use RUN-DEPLOY.bat from Windows."
  exit 1
fi

if [[ ! -f deploy/nginx-docker.conf ]]; then
  log "Creating deploy/nginx-docker.conf (was missing)"
  cat > deploy/nginx-docker.conf << 'NGINXEOF'
# IMIS Docker nginx — HTTP only on port 80
server {
    listen 80;
    server_name _;
    resolver 127.0.0.11 valid=10s ipv6=off;
    client_max_body_size 32m;
    location /api/health {
        set $imis_upstream app:5002;
        proxy_pass http://$imis_upstream;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto http;
    }
    location /uploads/ {
        set $imis_upstream app:5002;
        proxy_pass http://$imis_upstream;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto http;
    }
    location / {
        set $imis_upstream app:5002;
        proxy_pass http://$imis_upstream;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto http;
        proxy_read_timeout 120s;
    }
}
NGINXEOF
fi

if [[ ! -f .env.docker.example ]]; then
  log "Creating .env.docker.example (was missing)"
  cat > .env.docker.example << 'ENVEOF'
NODE_ENV=production
HOST=0.0.0.0
PORT=5002
FORCE_HTTPS=false
JWT_SECRET=CHANGE_ME_LONG_RANDOM_64_CHARS_MINIMUM
DB_HOST=db
DATABASE_HOST=db
DB_PORT=3306
DB_USER=imis_app
DB_PASS=CHANGE_ME_SAME_AS_IMIS_DB_PASS
DB_NAME=iims_school_system
MYSQL_ROOT_PASSWORD=CHANGE_ME_ROOT_PASSWORD
IMIS_DB_PASS=CHANGE_ME_SAME_AS_DB_PASS
REDIS_URL=redis://redis:6379
FRONTEND_ORIGIN=http://46.202.135.220
ENVEOF
fi

log "Installing deploy/502-fix-lib.sh + FIX-502-NOW.sh + VPS-FIX-NOW.sh"
mkdir -p deploy

if [[ -f deploy/502-fix-lib.sh ]]; then
  log "deploy/502-fix-lib.sh already present"
else
  log "WARN: deploy/502-fix-lib.sh missing — upload project or run UPLOAD-AND-DEPLOY.ps1"
fi

if [[ -f FIX-502-NOW.sh ]]; then
  log "FIX-502-NOW.sh already present — running it first"
  chmod +x FIX-502-NOW.sh deploy/502-fix-lib.sh 2>/dev/null || true
  if [[ -f deploy/502-fix-lib.sh ]]; then
    exec bash FIX-502-NOW.sh
  fi
fi

log "Installing VPS-FIX-NOW.sh (requires deploy/502-fix-lib.sh on VPS)"
cat > VPS-FIX-NOW.sh << 'ENDOFFILE'
#!/usr/bin/env bash
set -euo pipefail
APP_DIR="${APP_DIR:-/var/www/imis}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
VPS_IP="${VPS_IP:-46.202.135.220}"
log() { echo "[VPS-FIX-NOW] $(date -u +%H:%M:%S) $*"; }
if [[ "${EUID:-0}" -ne 0 ]]; then log "ERROR: Run as root"; exit 1; fi
if [[ "$(pwd)" != "${APP_DIR}" ]]; then
  if [[ -d "${APP_DIR}" && -f "${APP_DIR}/${COMPOSE_FILE}" ]]; then cd "${APP_DIR}";
  else log "ERROR: cd ${APP_DIR} first"; exit 1; fi
fi
[[ -f "${COMPOSE_FILE}" ]] || { log "ERROR: ${COMPOSE_FILE} missing"; exit 1; }
[[ -f deploy/nginx-docker.conf ]] || { log "ERROR: deploy/nginx-docker.conf missing"; exit 1; }
log "=== Stop host nginx + PM2 ==="
systemctl stop nginx 2>/dev/null || true
systemctl disable nginx 2>/dev/null || true
command -v pm2 >/dev/null 2>&1 && pm2 delete all 2>/dev/null || true
log "=== Ensure .env ==="
if [[ ! -f .env ]]; then
  [[ -f .env.docker.example ]] || { log "ERROR: .env.docker.example missing"; exit 1; }
  cp .env.docker.example .env && chmod 600 .env
  log "Created .env from .env.docker.example"
fi
patch_env() {
  local jwt dbpass rootpass
  jwt="$(grep -E '^JWT_SECRET=' .env 2>/dev/null | cut -d= -f2- | tr -d ' \r' || true)"
  if [[ -z "${jwt}" || "${jwt}" == CHANGE_ME* ]]; then
    jwt="$(openssl rand -base64 48 | tr -d '\n/+=' | head -c 64)"
    grep -q '^JWT_SECRET=' .env && sed -i "s|^JWT_SECRET=.*|JWT_SECRET=${jwt}|" .env || echo "JWT_SECRET=${jwt}" >> .env
    log "Generated JWT_SECRET"
  fi
  dbpass="$(grep -E '^IMIS_DB_PASS=' .env 2>/dev/null | cut -d= -f2- | tr -d ' \r' || true)"
  [[ -z "${dbpass}" || "${dbpass}" == change-me* || "${dbpass}" == CHANGE_ME* ]] && dbpass="$(grep -E '^DB_PASS=' .env 2>/dev/null | cut -d= -f2- | tr -d ' \r' || true)"
  if [[ -z "${dbpass}" || "${dbpass}" == change-me* || "${dbpass}" == CHANGE_ME* ]]; then
    dbpass="$(openssl rand -base64 24 | tr -dc 'A-Za-z0-9' | head -c 24)"
    log "Generated IMIS_DB_PASS / DB_PASS"
  fi
  rootpass="$(grep -E '^MYSQL_ROOT_PASSWORD=' .env 2>/dev/null | cut -d= -f2- | tr -d ' \r' || true)"
  if [[ -z "${rootpass}" || "${rootpass}" == change-me* || "${rootpass}" == CHANGE_ME* ]]; then
    if docker volume inspect imis_imis_db_data >/dev/null 2>&1; then
      log "Existing DB volume — skip MYSQL_ROOT_PASSWORD regeneration"
      rootpass=""
    else
      rootpass="$(openssl rand -base64 24 | tr -dc 'A-Za-z0-9' | head -c 24)"
      log "Generated MYSQL_ROOT_PASSWORD"
    fi
  fi
  sed -i 's|^DB_HOST=.*|DB_HOST=db|' .env
  sed -i 's|^DATABASE_HOST=.*|DATABASE_HOST=db|' .env
  grep -q '^DATABASE_HOST=' .env || echo 'DATABASE_HOST=db' >> .env
  sed -i 's|^DB_PORT=.*|DB_PORT=3306|' .env
  sed -i 's|^DB_USER=.*|DB_USER=imis_app|' .env
  sed -i "s|^DB_PASS=.*|DB_PASS=${dbpass}|" .env
  sed -i "s|^IMIS_DB_PASS=.*|IMIS_DB_PASS=${dbpass}|" .env
  grep -q '^IMIS_DB_PASS=' .env || echo "IMIS_DB_PASS=${dbpass}" >> .env
  if [[ -n "${rootpass}" ]]; then
    sed -i "s|^MYSQL_ROOT_PASSWORD=.*|MYSQL_ROOT_PASSWORD=${rootpass}|" .env
    grep -q '^MYSQL_ROOT_PASSWORD=' .env || echo "MYSQL_ROOT_PASSWORD=${rootpass}" >> .env
  fi
  sed -i 's|^DB_NAME=.*|DB_NAME=iims_school_system|' .env
  sed -i 's|^REDIS_URL=.*|REDIS_URL=redis://redis:6379|' .env
  sed -i 's|^FORCE_HTTPS=.*|FORCE_HTTPS=false|' .env
  grep -q '^FORCE_HTTPS=' .env || echo 'FORCE_HTTPS=false' >> .env
  sed -i 's|^NODE_ENV=.*|NODE_ENV=production|' .env
  sed -i 's|^HOST=.*|HOST=0.0.0.0|' .env
  sed -i 's|^PORT=.*|PORT=5002|' .env
  sed -i "s|^FRONTEND_ORIGIN=.*|FRONTEND_ORIGIN=http://${VPS_IP}|" .env
  grep -q '^FRONTEND_ORIGIN=' .env || echo "FRONTEND_ORIGIN=http://${VPS_IP}" >> .env
  chmod 600 .env
}
patch_env
log "=== Validate nginx ==="
docker run --rm -v "${APP_DIR}/deploy/nginx-docker.conf:/etc/nginx/conf.d/default.conf:ro" nginx:1.27-alpine nginx -t
log "=== Docker down (no -v) ==="
docker compose -f "${COMPOSE_FILE}" down
log "=== Docker up --build ==="
docker compose -f "${COMPOSE_FILE}" up -d --build
log "=== Wait 60s ==="
sleep 60
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
docker compose -f "${COMPOSE_FILE}" logs app --tail 30
docker compose -f "${COMPOSE_FILE}" logs nginx --tail 20
ufw allow 80/tcp 2>/dev/null || true
if curl -sf --connect-timeout 15 http://127.0.0.1/api/health; then
  echo ""; log "SUCCESS — http://${VPS_IP}/"
else
  log "WARN: health check failed — docker logs imis_app --tail 80"
  exit 1
fi
ENDOFFILE

chmod +x VPS-FIX-NOW.sh
log "Running VPS-FIX-NOW.sh ..."
exec bash VPS-FIX-NOW.sh
