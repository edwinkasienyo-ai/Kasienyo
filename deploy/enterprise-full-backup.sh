#!/usr/bin/env bash
# THE-IMIS enterprise full backup — source, DB, uploads, nginx, ssl, env, pm2
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
STAMP="$(date -u +%Y-%m-%dT%H-%M-%SZ)"
BACKUP_ROOT="${BACKUP_ROOT:-/backups/theimis-${STAMP}}"

mkdir -p "${BACKUP_ROOT}"/{source,database,uploads,nginx,ssl,env,pm2,logs}

echo "[enterprise-backup] Writing to ${BACKUP_ROOT}"

# Application source (exclude heavy caches)
tar -czf "${BACKUP_ROOT}/source/app.tar.gz" \
  --exclude=node_modules \
  --exclude=.git \
  --exclude=dist \
  -C "$(dirname "${APP_DIR}")" "$(basename "${APP_DIR}")" 2>/dev/null || true

# Database
if [[ -f "${APP_DIR}/scripts/backup-db.sh" ]]; then
  (cd "${APP_DIR}" && bash scripts/backup-db.sh)
  cp -a "${APP_DIR}"/backups/*.sql "${BACKUP_ROOT}/database/" 2>/dev/null || true
else
  # shellcheck disable=SC1091
  source "${APP_DIR}/.env" 2>/dev/null || true
  mysqldump -h "${DB_HOST:-127.0.0.1}" -u "${DB_USER}" -p"${DB_PASS}" "${DB_NAME}" \
    > "${BACKUP_ROOT}/database/imis-${STAMP}.sql" 2>/dev/null || echo "[warn] mysqldump failed"
fi

# Uploads & storage
for dir in uploads storage; do
  if [[ -d "${APP_DIR}/${dir}" ]]; then
    tar -czf "${BACKUP_ROOT}/uploads/${dir}-${STAMP}.tar.gz" -C "${APP_DIR}" "${dir}"
  fi
done

# Nginx
if [[ -d /etc/nginx ]]; then
  cp -a /etc/nginx/sites-available "${BACKUP_ROOT}/nginx/" 2>/dev/null || true
  cp -a /etc/nginx/sites-enabled "${BACKUP_ROOT}/nginx/sites-enabled" 2>/dev/null || true
fi

# TLS
if [[ -d /etc/letsencrypt ]]; then
  tar -czf "${BACKUP_ROOT}/ssl/letsencrypt-${STAMP}.tar.gz" -C /etc letsencrypt 2>/dev/null || true
fi

# Environment (secrets — restrict permissions)
if [[ -f "${APP_DIR}/.env" ]]; then
  cp -a "${APP_DIR}/.env" "${BACKUP_ROOT}/env/.env"
  chmod 600 "${BACKUP_ROOT}/env/.env"
fi

# PM2
if command -v pm2 >/dev/null 2>&1; then
  pm2 save 2>/dev/null || true
  cp -a "${HOME}/.pm2" "${BACKUP_ROOT}/pm2/" 2>/dev/null || true
fi

cat > "${BACKUP_ROOT}/RECOVERY.txt" <<EOF
THE-IMIS backup ${STAMP}
Restore order:
1. Restore MySQL from database/
2. Extract uploads/*.tar.gz into APP_DIR
3. Restore .env from env/
4. Deploy source from source/app.tar.gz or git
5. Restore nginx + ssl, then: pm2 start ecosystem.config.cjs --env production
Rollback script: ${APP_DIR}/deploy/rollback.sh
EOF

echo "[enterprise-backup] Complete: ${BACKUP_ROOT}"
ls -la "${BACKUP_ROOT}"
