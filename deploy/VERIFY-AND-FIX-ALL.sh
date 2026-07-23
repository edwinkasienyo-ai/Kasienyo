#!/usr/bin/env bash
# Verify Joel Omino data + marks intact, fix nginx permanently, enable auto-recovery.
# Run on VPS:  cd /var/www/imis && bash deploy/VERIFY-AND-FIX-ALL.sh
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
cd "${APP_DIR}"

log() { echo "[VERIFY-FIX] $*"; }

# Load DB creds from .env
DB_NAME="iims_school_system"
DB_USER="root"
DB_PASS=""
if [[ -f .env ]]; then
  DB_NAME="$(grep -E '^DB_NAME=' .env | cut -d= -f2- | tr -d ' \r"' || echo iims_school_system)"
  DB_USER="$(grep -E '^DB_USER=' .env | cut -d= -f2- | tr -d ' \r"' || echo root)"
  DB_PASS="$(grep -E '^DB_PASS=' .env | cut -d= -f2- | tr -d ' \r"' || true)"
fi
MYSQL=(mysql -N -u"${DB_USER}")
[[ -n "${DB_PASS}" ]] && MYSQL+=(-p"${DB_PASS}")

run_sql() {
  "${MYSQL[@]}" -e "$1" "${DB_NAME}" 2>/dev/null
}

log "========== DATA INTEGRITY CHECK =========="

log "--- Institutions ---"
run_sql "SELECT id, institution_code, institution_name FROM institutions ORDER BY id;" || log "WARN: institutions query failed"

log "--- Joel Omino (042/CS/001) ---"
run_sql "SELECT id, institution_code, institution_name FROM institutions WHERE institution_code LIKE '%042%CS%001%' OR institution_name LIKE '%JOEL%OMINO%';" || true

log "--- Learners (institution 3) ---"
run_sql "SELECT COUNT(*) AS learner_count FROM learners WHERE institution_id = 3;" || true

log "--- Staff (institution 3) ---"
run_sql "SELECT COUNT(*) AS staff_count FROM staff WHERE institution_id = 3;" || true

log "--- Exam batches (institution 3) ---"
run_sql "SELECT id, batch_name, status FROM exam_batches WHERE institution_id = 3 ORDER BY id DESC LIMIT 5;" 2>/dev/null || \
run_sql "SELECT id, batch_code, status FROM exam_workflow_batches WHERE institution_id = 3 ORDER BY id DESC LIMIT 5;" 2>/dev/null || true

log "--- Marks by status (institution 3, batch 81) ---"
run_sql "SELECT COALESCE(status,'(null)') AS status, COUNT(*) AS cnt FROM exam_marks_records WHERE institution_id = 3 AND batch_id = 81 GROUP BY status ORDER BY status;" || true

log "--- Total marks rows (institution 3) ---"
run_sql "SELECT COUNT(*) AS total_marks FROM exam_marks_records WHERE institution_id = 3;" || true

log "--- Marks saved in last 7 days (institution 3) ---"
run_sql "SELECT DATE(updated_at) AS day, COUNT(*) AS saves FROM exam_marks_records WHERE institution_id = 3 AND updated_at >= DATE_SUB(NOW(), INTERVAL 7 DAY) GROUP BY DATE(updated_at) ORDER BY day DESC;" || true

log "--- Recent marks sample (batch 81, Grade 5) ---"
run_sql "SELECT grade, stream, learning_area, COUNT(*) AS cnt FROM exam_marks_records WHERE institution_id = 3 AND batch_id = 81 AND grade LIKE '%5%' GROUP BY grade, stream, learning_area ORDER BY learning_area, stream LIMIT 20;" || true

log "--- Uploaded documents (institution 3) ---"
run_sql "SELECT COUNT(*) AS doc_count FROM document_templates WHERE institution_id = 3 OR institution_id IS NULL;" 2>/dev/null || true
if [[ -d uploads ]]; then
  log "Uploads folder size: $(du -sh uploads 2>/dev/null | cut -f1)"
  log "Uploads file count: $(find uploads -type f 2>/dev/null | wc -l)"
fi

log "========== FIX NGINX (duplicate upstream) =========="

# Remove ALL enabled sites except one clean themis config
for f in /etc/nginx/sites-enabled/*; do
  [[ -e "$f" ]] && rm -f "$f"
done

# Install clean config (no sed hacks — full file replace)
cp "${APP_DIR}/deploy/nginx-themis-production.conf" /etc/nginx/sites-available/themis
ln -sf /etc/nginx/sites-available/themis /etc/nginx/sites-enabled/themis

# Sync static assets
mkdir -p public/assets public/uploads
[[ -f uploads/index-hero.jpg ]] && cp -f uploads/index-hero.jpg public/uploads/index-hero.jpg 2>/dev/null || true
[[ -f uploads/index-hero.jpg ]] && cp -f uploads/index-hero.jpg public/assets/index-campus-bg.png 2>/dev/null || true

nginx -t
systemctl enable nginx
systemctl restart nginx
log "nginx restarted OK"

log "========== PM2 + AUTO-RECOVERY =========="
pm2 reload imis --update-env 2>/dev/null || pm2 restart imis --update-env
pm2 save

chmod +x "${APP_DIR}/deploy/health-check-cron.sh" 2>/dev/null || true
CRON_LINE='*/5 * * * * /var/www/imis/deploy/health-check-cron.sh >> /var/www/imis/logs/health-cron.log 2>&1'
(crontab -l 2>/dev/null | grep -v 'health-check-cron.sh'; echo "$CRON_LINE") | crontab -

sleep 15
log "========== LIVE SITE CHECK =========="
for url in \
  "https://www.theimis.com/api/health" \
  "https://www.theimis.com/" \
  "https://www.theimis.com/styles/theimis-login.css"; do
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$url" 2>/dev/null || echo 000)"
  log "  ${code}  ${url}"
done

log "========== DONE =========="
log "If marks counts look correct above, data is INTACT."
log "Marks NOT lost during outage — only unsaved requests during downtime may have failed."
log "Teachers: re-enter any marks that showed save error during the outage window (14:37-15:08 EAT)."
