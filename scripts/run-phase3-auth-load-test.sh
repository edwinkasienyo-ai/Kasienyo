#!/usr/bin/env bash
# Run authenticated Phase 3 exam load test. Usage: bash run-phase3-auth-load-test.sh
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
TOKEN_FILE="${TOKEN_FILE:-/tmp/imis_load_test_token}"
REPORT="${APP_DIR}/scripts/reports/phase3-auth-load-test-$(date +%Y%m%d-%H%M).txt"

if [[ ! -f "$TOKEN_FILE" ]]; then
  echo "Token file missing: $TOKEN_FILE"
  exit 1
fi

TOKEN="$(tr -d '\r\n' < "$TOKEN_FILE")"
BASE="http://127.0.0.1:5002"
HDR=(-H "Authorization: Bearer ${TOKEN}" -H "X-Forwarded-Proto: https")

mkdir -p "$(dirname "$REPORT")"
{
  echo "=== Phase 3 Authenticated Load Test ==="
  echo "Started: $(date)"
  echo "User: institution_id=3 (Joel Omino HOI2)"
  echo ""
  echo "--- Smoke tests ---"
} | tee "$REPORT"

for path in \
  "/api/dashboard/summary?institution_id=3" \
  "/api/exam-engine/workflow/batches?institution_id=3" \
  "/api/exam-engine/workflow/entry-auth/active-banner?institution_id=3" \
  "/api/exam-engine/workflow/merit-report/institution-wide?institution_id=3&batch_number=26-27-02-MT-ALL-001"; do
  CODE=$(curl -sf -o /dev/null -w "%{http_code}" --max-time 30 "${HDR[@]}" "${BASE}${path}" || echo "000")
  echo "${CODE} ${path}" | tee -a "$REPORT"
done

run_load() {
  local label="$1"
  local path="$2"
  local n="${3:-50}"
  local pass=0 fail=0 total=0
  for i in $(seq 1 "$n"); do
    local start end
    start=$(date +%s%3N)
    if curl -sf --max-time 25 "${HDR[@]}" "${BASE}${path}" >/dev/null 2>&1; then
      pass=$((pass + 1))
    else
      fail=$((fail + 1))
    fi
    end=$(date +%s%3N)
    total=$((total + end - start))
  done
  local avg=$((total / n))
  local err=$((fail * 100 / n))
  echo "${label}: pass=${pass} fail=${fail} err%=${err} avg_ms=${avg}" | tee -a "$REPORT"
}

echo "" | tee -a "$REPORT"
echo "--- Load: 50 requests each ---" | tee -a "$REPORT"
run_load "dashboard/summary" "/api/dashboard/summary?institution_id=3" 50
run_load "exam/batches" "/api/exam-engine/workflow/batches?institution_id=3" 50
run_load "exam/entry-auth" "/api/exam-engine/workflow/entry-auth/active-banner?institution_id=3" 50
run_load "exam/merit-report" "/api/exam-engine/workflow/merit-report/institution-wide?institution_id=3&batch_number=26-27-02-MT-ALL-001" 20

GATE="PASS"
grep -E "err%=[1-9][0-9]|err%=100" "$REPORT" >/dev/null && GATE="FAIL"
grep -E "avg_ms=[2-9][0-9]{3,}" "$REPORT" >/dev/null && GATE="FAIL"

{
  echo ""
  echo "Phase 3 authenticated gate: $GATE (target: error<1%, avg<2000ms)"
  echo "Finished: $(date)"
  echo "Report: $REPORT"
} | tee -a "$REPORT"

rm -f "$TOKEN_FILE"
chmod 600 "$REPORT" 2>/dev/null || true
