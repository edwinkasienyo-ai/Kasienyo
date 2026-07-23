#!/usr/bin/env bash
# Run ON VPS: bash /var/www/imis/scripts/vps-deploy-rev149.sh
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
DB_CONTAINER="${DB_CONTAINER:-imis_db}"
ARCHIVE="${IMIS_DEPLOY_ARCHIVE:-/tmp/imis-deploy-production.tgz}"
BACKUP_DIR="${IMIS_BACKUP_DIR:-/var/backups/imis}"

read_env_var() {
  local key="$1"
  if [ -f "$IMIS_ROOT/.env" ]; then
    grep -E "^${key}=" "$IMIS_ROOT/.env" 2>/dev/null | cut -d= -f2- | tr -d '\r' | sed 's/^["'\'']//;s/["'\'']$//' || true
  fi
}

cd "$IMIS_ROOT"

if [ -f "$ARCHIVE" ]; then
  echo "[IMIS] Extracting $ARCHIVE ..."
  tar xzf "$ARCHIVE"
fi

copy() {
  if [ -f "$1" ]; then
    dest="/app/$1"
    dest_dir=$(dirname "$dest")
    docker exec "$CONTAINER" mkdir -p "$dest_dir"
    docker cp "$1" "$CONTAINER:$dest"
    echo "  OK $1"
  else
    echo "  SKIP $1 (missing on host)"
  fi
}

echo "[IMIS] Section 7 — pre-deploy DB backup (non-blocking) ..."
mkdir -p "$BACKUP_DIR"
STAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="$BACKUP_DIR/iims_school_system_${STAMP}.sql"
BACKUP_OK=0
ROOT_PASS="$(read_env_var MYSQL_ROOT_PASSWORD)"
DB_PASS="$(read_env_var IMIS_DB_PASS)"
if [ -z "$DB_PASS" ]; then
  DB_PASS="$(read_env_var DB_PASS)"
fi

if docker ps --format '{{.Names}}' | grep -q "^${DB_CONTAINER}$"; then
  if [ -n "$ROOT_PASS" ]; then
    if docker exec -e MYSQL_PWD="$ROOT_PASS" "$DB_CONTAINER" \
      mysqldump -u root --single-transaction iims_school_system > "$BACKUP_FILE" 2>/dev/null; then
      BACKUP_OK=1
    fi
  fi
  if [ "$BACKUP_OK" -eq 0 ] && [ -n "$DB_PASS" ]; then
    if docker exec -e MYSQL_PWD="$DB_PASS" "$DB_CONTAINER" \
      mysqldump -u imis_app --single-transaction iims_school_system > "$BACKUP_FILE" 2>/dev/null; then
      BACKUP_OK=1
    fi
  fi
  if [ "$BACKUP_OK" -eq 1 ]; then
    echo "  Backup OK: $BACKUP_FILE"
  else
    echo "  BACKUP_WARN: mysqldump skipped (set MYSQL_ROOT_PASSWORD in .env) — continuing deploy"
    rm -f "$BACKUP_FILE" 2>/dev/null || true
  fi
else
  echo "  WARN: ${DB_CONTAINER} container not found — skipping mysqldump"
fi

echo "[IMIS] Section 4 — runtime DB wiring ..."
docker exec "$CONTAINER" printenv DB_HOST DATABASE_HOST DB_PORT NODE_ENV 2>/dev/null || true
ss -lntp 2>/dev/null | grep ':3306' || netstat -lntp 2>/dev/null | grep ':3306' || echo "  (no host :3306 listener or ss unavailable)"

echo "[IMIS] Telegram ops env (masked) ..."
for key in TELEGRAM_BOT_TOKEN TELEGRAM_CHAT_ID; do
  val=$(docker exec "$CONTAINER" printenv "$key" 2>/dev/null || true)
  if [ -n "$val" ]; then
    echo "  $key=set (${#val} chars)"
  else
    echo "  WARN: $key not set in container"
  fi
done

echo "[IMIS] Copying v149 tenant-hardening files into Docker ($CONTAINER) ..."
copy src/app.js
copy src/middleware/tenantGate.js
copy src/middleware/examTenantGate.js
copy src/middleware/institutionUploadsGate.js
copy src/utils/globalTemplateGuard.js
copy src/utils/tenantQueryScope.js
copy routes/exam-workflow-pipeline.js
copy routes/security-module-v527.js
copy routes/security-users.js
copy src/services/examWorkflowPipelineService.js
copy src/services/opsAlertService.js
copy src/services/institutionExamProfile.js
copy src/services/leaveRecoveryService.js
copy public/dashboard.html
copy public/css/imis-amendments-rev489.css
copy scripts/verify-tenant-gate-registration.js
copy scripts/test-cross-tenant-access.js
copy scripts/test-login-tenant-integrity.js
copy scripts/test-global-template-protection.js
copy scripts/seed-global-template-for-test.js
copy scripts/run-directive-500-login-marks-http-test.js
copy scripts/run-directive-500-fresh-login-test.js

echo "[IMIS] Restarting container ..."
docker restart "$CONTAINER"
sleep 18

echo "[IMIS] Health check ..."
curl -sf "http://127.0.0.1/api/health" || curl -sf "http://127.0.0.1:5002/api/health" || echo "HEALTH_WARN"

echo "[IMIS] Section 5 — in-container tenant gate verify ..."
docker exec -w /app "$CONTAINER" node scripts/verify-tenant-gate-registration.js || echo "GATE_VERIFY_WARN"

echo ""
echo "DEPLOY_COMPLETE rev149-tenant-hardening"
echo "Browser: Ctrl+Shift+R then sessionStorage.clear(); location.reload();"
