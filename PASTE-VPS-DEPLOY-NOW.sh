#!/usr/bin/env bash
# IMIS — VPS Part 2: full replace (PM2 + native MySQL)
# Paste on VPS: bash /tmp/PASTE-VPS-DEPLOY-NOW.sh
# Prerequisite: Windows Part 1 uploaded /tmp/imis-full-replace.tar.gz + /tmp/imis-deploy.sql
set -euo pipefail

APP_DIR="/var/www/imis"
ARCHIVE="/tmp/imis-full-replace.tar.gz"
SQL_DUMP="/tmp/imis-deploy.sql"
DOMAIN="www.theimis.com"
PORT="5002"
DB_NAME="${DB_NAME:-iims_school_system}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"

log() { echo "[deploy] $(date -u +%H:%M:%S) $*"; }

if [[ "${EUID:-0}" -ne 0 ]]; then
  log "Run as root: sudo bash $0"
  exit 1
fi

log "=== IMIS VPS Deploy Part 2 ==="

[[ -f "$ARCHIVE" ]] || { log "ERROR: missing $ARCHIVE — run Windows Part 1 first"; exit 1; }
[[ -f "$SQL_DUMP" ]] || { log "ERROR: missing $SQL_DUMP — run Windows Part 1 first"; exit 1; }

# --- Backup before wipe ---
BACKUP_ROOT="/root/imis-backups/${STAMP}"
mkdir -p "$BACKUP_ROOT"
[[ -f "$APP_DIR/.env" ]] && cp -a "$APP_DIR/.env" "$BACKUP_ROOT/.env" && log "Backed up .env"
[[ -d "$APP_DIR/uploads" ]] && tar -czf "$BACKUP_ROOT/uploads.tar.gz" -C "$APP_DIR" uploads 2>/dev/null || true

if [[ -f "$APP_DIR/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "$APP_DIR/.env" 2>/dev/null || true
  set +a
  if command -v mysqldump >/dev/null 2>&1 && [[ -n "${DB_USER:-}" && -n "${DB_NAME:-}" ]]; then
    mysqldump -h "${DB_HOST:-127.0.0.1}" -P "${DB_PORT:-3306}" -u "$DB_USER" ${DB_PASS:+-p"$DB_PASS"} "$DB_NAME" \
      > "$BACKUP_ROOT/vps-mysql-before.sql" 2>/dev/null || true
    log "MySQL backup attempted -> $BACKUP_ROOT/vps-mysql-before.sql"
  fi
fi

log "Stopping PM2 and Docker (if any)..."
command -v pm2 >/dev/null 2>&1 && pm2 stop all 2>/dev/null || true
docker compose -f "$APP_DIR/docker-compose.prod.yml" down 2>/dev/null || true

if [[ -d "$APP_DIR" ]]; then
  tar -czf "$BACKUP_ROOT/imis-app-old.tar.gz" -C /var/www imis 2>/dev/null || true
  find "$APP_DIR" -mindepth 1 -maxdepth 1 ! -name '.env' -exec rm -rf {} + 2>/dev/null || true
  log "Cleared $APP_DIR (kept .env until merge)"
else
  mkdir -p "$APP_DIR"
fi

mkdir -p "$APP_DIR/deploy/seeds" "$APP_DIR/logs" "$APP_DIR/uploads" "$APP_DIR/storage/uploads" "$APP_DIR/backups"

log "Extracting tarball..."
tar -xzf "$ARCHIVE" -C "$APP_DIR"
cp -f "$SQL_DUMP" "$APP_DIR/deploy/seeds/imis-full-production.sql"
chmod +x "$APP_DIR"/deploy/*.sh 2>/dev/null || true
sed -i 's/\r$//' "$APP_DIR"/PASTE-VPS-DEPLOY-NOW.sh 2>/dev/null || true

# --- .env: restore VPS backup OR template ---
ENV_BACKUP="$(ls -t /root/imis-backups/*/.env 2>/dev/null | head -1 || true)"
if [[ -f "$BACKUP_ROOT/.env" ]]; then
  cp -a "$BACKUP_ROOT/.env" "$APP_DIR/.env"
  log "Restored .env from pre-wipe backup"
elif [[ -n "$ENV_BACKUP" && -f "$ENV_BACKUP" ]]; then
  cp -a "$ENV_BACKUP" "$APP_DIR/.env"
  log "Restored .env from $ENV_BACKUP"
elif [[ -f "$APP_DIR/.env.production.example" ]]; then
  cp "$APP_DIR/.env.production.example" "$APP_DIR/.env"
  log "Created .env from .env.production.example — edit SMTP/DB secrets if first deploy"
else
  log "WARN: no .env template found"
fi

cd "$APP_DIR"
chmod 600 .env 2>/dev/null || true

merge_env() {
  local key="$1" val="$2"
  if grep -q "^${key}=" .env 2>/dev/null; then
    sed -i "s|^${key}=.*|${key}=${val}|" .env
  else
    echo "${key}=${val}" >> .env
  fi
}

merge_env NODE_ENV production
merge_env PORT "$PORT"
merge_env HOST "0.0.0.0"
merge_env APP_URL "https://${DOMAIN}"
merge_env FRONTEND_ORIGIN "https://${DOMAIN}"
merge_env DEBUG false
merge_env LOG_LEVEL error
merge_env DB_HOST "127.0.0.1"
merge_env DB_PORT "3306"
merge_env DB_NAME "$DB_NAME"
merge_env FORCE_HTTPS true
merge_env ENABLE_CSP true
merge_env DISABLE_API_RATE_LIMIT true
merge_env RATE_LIMIT_API_MAX 100000
merge_env IIMS_APPROVAL_GATE true

if ! grep -q '^DB_USER=' .env 2>/dev/null; then
  merge_env DB_USER imis_app
fi
if ! grep -q '^REDIS_URL=' .env 2>/dev/null; then
  merge_env REDIS_URL "redis://127.0.0.1:6379"
fi

log ".env merged (DISABLE_API_RATE_LIMIT=true, DB_NAME=${DB_NAME})"

# --- MySQL: ensure DB + import dump ---
set -a
# shellcheck disable=SC1091
source .env
set +a

DB_USER="${DB_USER:-imis_app}"
DB_PASS="${DB_PASS:-changeme}"

mysql_root() {
  if mysql -u root -e "SELECT 1" >/dev/null 2>&1; then
    mysql -u root "$@"
  else
    mysql -u root -p "$@"
  fi
}

log "Preparing MySQL database ${DB_NAME}..."
mysql_root <<SQL
CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '${DB_USER}'@'localhost' IDENTIFIED BY '${DB_PASS}';
GRANT ALL PRIVILEGES ON \`${DB_NAME}\`.* TO '${DB_USER}'@'localhost';
FLUSH PRIVILEGES;
SQL

log "Importing SQL (5–15 min)..."
mysql_root -e "DROP DATABASE IF EXISTS \`${DB_NAME}\`; CREATE DATABASE \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql_root "${DB_NAME}" < "$SQL_DUMP"
log "Import OK"

log "Verifying Joel Omino sample rows..."
mysql_root "${DB_NAME}" -e "SELECT id, institution_name FROM institutions WHERE id=3 LIMIT 1;" || true

# --- Node + PM2 (entry: src/server.js via ecosystem.config.js) ---
if ! command -v node >/dev/null 2>&1; then
  log "Installing Node 20..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi

command -v pm2 >/dev/null 2>&1 || npm install -g pm2

log "npm install --omit=dev ..."
export NODE_ENV=production
cd "$APP_DIR"
npm install --omit=dev

mkdir -p logs uploads storage/uploads backups

log "Starting PM2 (ecosystem.config.js -> src/server.js)..."
pm2 delete imis 2>/dev/null || true
pm2 start ecosystem.config.js --env production
pm2 save
pm2 startup systemd -u root --hp /root 2>/dev/null | tail -1 | bash 2>/dev/null || true

sleep 6

if [[ -f /etc/nginx/sites-enabled/themis ]] || [[ -f /etc/nginx/sites-enabled/imis ]] || [[ -f /etc/nginx/sites-available/themis ]]; then
  log "Reloading nginx..."
  nginx -t && systemctl reload nginx 2>/dev/null || service nginx reload 2>/dev/null || true
elif [[ -d /etc/nginx ]]; then
  rm -f /etc/nginx/sites-enabled/default 2>/dev/null || true
  if [[ -f deploy/nginx-themis-production.conf ]]; then
    cp deploy/nginx-themis-production.conf /etc/nginx/sites-available/themis
    ln -sf /etc/nginx/sites-available/themis /etc/nginx/sites-enabled/themis
    nginx -t && systemctl reload nginx 2>/dev/null || true
  fi
fi

log "=== VERIFY ==="
pm2 list || true
echo "--- local health ---"
curl -sf "http://127.0.0.1:${PORT}/api/health" | head -c 400 || log "WARN: local health failed"
echo ""
echo "--- HTTPS ---"
curl -sf "https://${DOMAIN}/api/health" | head -c 400 || log "WARN: HTTPS health failed (DNS/SSL?)"
echo ""

log "=== DONE ==="
log "Site:    https://${DOMAIN}/"
log "Login:   https://${DOMAIN}/"
log "Health:  https://${DOMAIN}/api/health"
log "Build:   https://${DOMAIN}/api/build-info"
log "Test login username: 952252"
log "PM2 logs: pm2 logs imis --lines 50"
log "Backups:  ${BACKUP_ROOT}"
