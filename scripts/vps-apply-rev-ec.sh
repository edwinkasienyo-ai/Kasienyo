#!/bin/bash
set -e
cd /var/www/imis
mkdir -p src/services/analytics public/js public/css sql/migrations routes scripts jobs

ARCHIVE="${1:-}"
if [ -n "$ARCHIVE" ]; then
  if [ ! -f "$ARCHIVE" ]; then
    echo "Archive not found: $ARCHIVE"
    exit 1
  fi
  tar xzf "$ARCHIVE" -C /var/www/imis
fi

find scripts -maxdepth 1 -type f \( -name '*.sh' -o -name '*.js' \) -exec sed -i 's/\r$//' {} + 2>/dev/null || true

run_sql() {
  local file="$1"
  if [ ! -f "$file" ]; then
    echo "Skip missing $file"
    return 0
  fi
  echo "Applying $(basename "$file")..."
  if docker ps --format '{{.Names}}' 2>/dev/null | grep -qx imis_db; then
    PW="$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD | tr -d '\r')"
    docker exec -i imis_db mysql -uroot -p"$PW" iims_school_system < "$file"
  else
    DB_HOST="$(grep -E '^DB_HOST=' .env 2>/dev/null | head -1 | cut -d= -f2- | tr -d '\r')"
    DB_PORT="$(grep -E '^DB_PORT=' .env 2>/dev/null | head -1 | cut -d= -f2- | tr -d '\r')"
    DB_USER="$(grep -E '^DB_USER=' .env 2>/dev/null | head -1 | cut -d= -f2- | tr -d '\r')"
    DB_PASS="$(grep -E '^DB_PASS=' .env 2>/dev/null | head -1 | cut -d= -f2- | tr -d '\r')"
    DB_NAME="$(grep -E '^DB_NAME=' .env 2>/dev/null | head -1 | cut -d= -f2- | tr -d '\r')"
    DB_HOST="${DB_HOST:-127.0.0.1}"
    DB_PORT="${DB_PORT:-3306}"
    DB_USER="${DB_USER:-imis_app}"
    DB_NAME="${DB_NAME:-iims_school_system}"
    mysql -h "$DB_HOST" -P "$DB_PORT" -u"$DB_USER" -p"$DB_PASS" "$DB_NAME" < "$file"
  fi
}

echo "=== STEP 1: SQL migrations 031/032 ==="
run_sql sql/migrations/031_enterprise_communications.sql || true
run_sql sql/migrations/032_formative_assessments.sql || true

echo "=== STEP 2: Migration 033 columns ==="
if [ -f scripts/apply-migration-033.js ]; then
  node scripts/apply-migration-033.js || true
fi

echo "=== STEP 2b: Migration 033 triggers (root) ==="
if [ -f scripts/vps-apply-triggers-033.sh ]; then
  bash scripts/vps-apply-triggers-033.sh || true
fi

echo "=== STEP 3: Restore John2026 ==="
if [ -f scripts/restore-john2026-joel-omino.js ]; then
  node scripts/restore-john2026-joel-omino.js --apply || true
fi

echo "=== STEP 4: AIC Phase 1 verify ==="
if [ -f scripts/verify-aic-phase1-vps.js ]; then
  node scripts/verify-aic-phase1-vps.js || true
fi

echo "=== STEP 5: PM2 restart ==="
pm2 restart imis --update-env
pm2 save

[ -n "$ARCHIVE" ] && rm -f "$ARCHIVE"
echo DEPLOY_OK
