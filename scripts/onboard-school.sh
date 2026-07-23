#!/usr/bin/env bash
# Onboard a new school — run after institution created in DB.
# Usage: bash scripts/onboard-school.sh <institution_id> <school_name>
set -euo pipefail

INST_ID="${1:-}"
SCHOOL_NAME="${2:-}"
APP_DIR="${APP_DIR:-/var/www/imis}"

if [[ -z "$INST_ID" ]]; then
  echo "Usage: $0 <institution_id> <school_name>"
  exit 1
fi

cd "$APP_DIR"
echo "=== Onboarding institution $INST_ID ($SCHOOL_NAME) ==="

node -e "
require('dotenv').config();
const { query } = require('./src/config/db');
(async () => {
  const rows = await query('SELECT id, institution_name, institution_code FROM institutions WHERE id=? LIMIT 1', [process.argv[1]]);
  if (!rows.length) { console.error('Institution not found'); process.exit(1); }
  console.log('Found:', rows[0]);
  const users = await query('SELECT COUNT(*) c FROM users WHERE institution_id=?', [process.argv[1]]);
  const learners = await query('SELECT COUNT(*) c FROM learners WHERE institution_id=?', [process.argv[1]]);
  console.log('Users:', users[0].c, 'Learners:', learners[0].c);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
" "$INST_ID"

node scripts/apply-performance-indexes.js 2>/dev/null || true
node scripts/audit-tenant-isolation.js 2>/dev/null || true
curl -sf --max-time 15 -H "X-Forwarded-Proto: https" "http://127.0.0.1:5002/api/health" && echo ""
curl -sf --max-time 15 -H "X-Forwarded-Proto: https" "http://127.0.0.1:5002/api/dashboard/summary?institution_id=${INST_ID}" | head -c 200 && echo "..."

echo "Onboarding checks complete for institution $INST_ID"
echo "Manual: assign HOI user, enable modules, test exam workflow in dashboard"
