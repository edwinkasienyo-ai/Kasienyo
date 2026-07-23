#!/usr/bin/env bash
# THE-IMIS — Full replace on Hostinger VPS (www.theimis.com)
# Removes old site files, keeps MySQL Docker volume, deploys current BASIC EDUCATION stack.
#
# Run ON THE VPS after upload/extract:
#   cd /var/www/imis && bash HOSTINGER-REPLACE-ALL.sh
#
# Or triggered automatically by UPLOAD-AND-DEPLOY.ps1 from Windows.
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
VPS_IP="${VPS_IP:-46.202.135.220}"
STAMP="${IIMS_BUILD_STAMP:-rev504-full-theimis-deploy}"

log() { echo "[HOSTINGER-REPLACE] $(date -u +%H:%M:%S) $*"; }

if [[ "${EUID:-0}" -ne 0 ]]; then
  echo "Run as root: sudo bash $0"
  exit 1
fi

mkdir -p "${APP_DIR}/logs" "${APP_DIR}/backups"
cd "${APP_DIR}"

[[ -f "${COMPOSE_FILE}" ]] || { log "ERROR: ${COMPOSE_FILE} missing — upload project first"; exit 1; }

# --- Backup secrets before any wipe ---
ENV_BACKUP="/tmp/imis-env-backup-$(date -u +%Y%m%dT%H%M%SZ).env"
if [[ -f .env ]]; then
  cp -a .env "${ENV_BACKUP}"
  log "Backed up .env → ${ENV_BACKUP}"
fi

# --- Stop old stacks (Hostinger default pages, PM2, prior Docker) ---
log "Stopping PM2 and old processes..."
command -v pm2 >/dev/null 2>&1 && pm2 delete all 2>/dev/null || true
command -v pm2 >/dev/null 2>&1 && pm2 save --force 2>/dev/null || true

log "Stopping Docker stack (keeping database volume)..."
docker compose -f "${COMPOSE_FILE}" down 2>/dev/null || true

# --- Remove legacy Hostinger / old app trees (NOT docker volumes) ---
log "Removing legacy web roots (old themis.com content)..."
for LEGACY in /var/www/html /var/www/themis /var/www/theimis /root/imis /root/BASIC\ EDUCATION; do
  if [[ -d "${LEGACY}" && "${LEGACY}" != "${APP_DIR}" ]]; then
    rm -rf "${LEGACY:?}"/* "${LEGACY:?}"/.[!.]* 2>/dev/null || true
    log "Cleared ${LEGACY}"
  fi
done

# Remove stray deploy artifacts inside APP_DIR (keep uploads/logs/backups/.env)
log "Pruning obsolete files under ${APP_DIR}..."
find "${APP_DIR}" -maxdepth 1 -type f \( -name 'imis-*-deploy.tar.gz' -o -name 'imis-*-deploy.zip' \) -delete 2>/dev/null || true

# Restore .env after extract may have skipped it
if [[ ! -f .env ]]; then
  if [[ -f "${ENV_BACKUP}" ]]; then
    cp -a "${ENV_BACKUP}" .env
    log "Restored .env from backup"
  elif [[ -f .env.docker.example ]]; then
    cp -a .env.docker.example .env
    log "Created .env from .env.docker.example — EDIT SECRETS before production traffic"
  fi
fi
chmod 600 .env 2>/dev/null || true

# Production defaults for live site
grep -q '^NODE_ENV=' .env 2>/dev/null && sed -i 's/^NODE_ENV=.*/NODE_ENV=production/' .env || echo 'NODE_ENV=production' >> .env
grep -q '^FRONTEND_ORIGIN=' .env 2>/dev/null || echo 'FRONTEND_ORIGIN=https://www.theimis.com' >> .env
grep -q '^IIMS_BUILD_STAMP=' .env 2>/dev/null && sed -i "s/^IIMS_BUILD_STAMP=.*/IIMS_BUILD_STAMP=${STAMP}/" .env || echo "IIMS_BUILD_STAMP=${STAMP}" >> .env
grep -q '^REDIS_URL=' .env 2>/dev/null || echo 'REDIS_URL=redis://redis:6379' >> .env
grep -q '^FORCE_HTTPS=' .env 2>/dev/null || echo 'FORCE_HTTPS=false' >> .env

# --- Host nginx: only www.theimis.com → Docker (no default Hostinger page) ---
log "Configuring host nginx (disable default site)..."
if command -v nginx >/dev/null 2>&1; then
  rm -f /etc/nginx/sites-enabled/default 2>/dev/null || true
  if [[ -f deploy/nginx-host-ssl-proxy.conf ]]; then
    cp -f deploy/nginx-host-ssl-proxy.conf /etc/nginx/sites-available/imis
    ln -sf /etc/nginx/sites-available/imis /etc/nginx/sites-enabled/imis
    nginx -t && systemctl reload nginx 2>/dev/null || service nginx reload 2>/dev/null || true
    log "Host nginx → imis SSL proxy (Docker :8080)"
  fi
fi

# --- Build & start current system ---
log "Starting upgraded THE-IMIS (Docker)..."
export APP_DIR COMPOSE_FILE VPS_IP
bash "${APP_DIR}/VPS-FIX-NOW.sh"

log "=== REPLACE COMPLETE ==="
if [[ -f "${APP_DIR}/deploy/import-db-docker.sh" && -f "${APP_DIR}/deploy/seeds/imis-full-production.sql" ]]; then
  log "Importing full database seed (Joel Omino + all institutions)..."
  sed -i 's/\r$//' "${APP_DIR}/deploy/import-db-docker.sh" 2>/dev/null || true
  sed -i 's/\r$//' "${APP_DIR}/IMPORT-DATA-NOW.sh" 2>/dev/null || true
  if bash "${APP_DIR}/deploy/import-db-docker.sh" "${APP_DIR}/deploy/seeds/imis-full-production.sql" 2>&1 | tee -a "${APP_DIR}/logs/import-db.log"; then
    log "Database import OK"
  else
    log "WARN: DB import failed - run on VPS: cd ${APP_DIR} && bash IMPORT-DATA-NOW.sh"
  fi
fi
log "=== LIVE ==="
log "Site: https://www.theimis.com/"
log "Health: http://${VPS_IP}/api/health"
log "Build: ${STAMP}"
log "If OTP/SMS fails: ensure AT_* and SMTP_* in ${APP_DIR}/.env then: docker compose -f ${COMPOSE_FILE} up -d --build app"
