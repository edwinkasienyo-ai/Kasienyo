#!/bin/bash
# One-shot VPS finish — run: bash scripts/vps-finish-all.sh
set -e
cd /var/www/imis

strip_crlf() {
  find scripts -maxdepth 1 -type f \( -name '*.sh' -o -name '*.js' \) -exec sed -i 's/\r$//' {} + 2>/dev/null || true
}

strip_crlf

echo "=== 1. Migrations (Docker MySQL) ==="
PW="$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD | tr -d '\r')"
docker exec -i imis_db mysql -uroot -p"$PW" iims_school_system < sql/migrations/031_enterprise_communications.sql 2>/dev/null || true
docker exec -i imis_db mysql -uroot -p"$PW" iims_school_system < sql/migrations/032_formative_assessments.sql 2>/dev/null || true
docker exec imis_db mysql -uroot -p"$PW" iims_school_system -N -e \
  "SELECT table_name FROM information_schema.tables WHERE table_schema='iims_school_system' AND table_name IN ('enterprise_communications','enterprise_communication_inbox','formative_assessments') ORDER BY 1;"
echo "STEP1_OK"

echo "=== 2. Exam protection columns (033) ==="
node scripts/apply-migration-033.js
echo "STEP2_OK"

echo "=== 2b. Exam protection triggers (MySQL root) ==="
bash scripts/vps-apply-triggers-033.sh
echo "STEP2b_OK"

echo "=== 3. Restore John2026 ==="
node scripts/restore-john2026-joel-omino.js --apply
echo "STEP3_OK"

echo "=== 4. AIC Phase 1 verification ==="
node scripts/verify-aic-phase1-vps.js
echo "STEP4_OK"

echo "=== 5. Restart PM2 ==="
pm2 restart imis --update-env
pm2 save
echo "STEP5_OK"

echo "FINISH_OK"
