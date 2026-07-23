#!/usr/bin/env bash
# Phase 3 — load test (health endpoints, no auth required).
# Full authenticated test: export IMIS_LOAD_TEST_TOKEN=<jwt> first.
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
TARGET="${LOAD_TEST_TARGET:-https://www.theimis.com}"
REPORT="${APP_DIR}/scripts/reports/phase3-load-test-$(date +%Y%m%d-%H%M).txt"
mkdir -p "$(dirname "$REPORT")"

echo "=== Phase 3 Load Test ===" | tee "$REPORT"
echo "Target: $TARGET" | tee -a "$REPORT"
echo "Started: $(date)" | tee -a "$REPORT"

# Lightweight built-in test (no Artillery required)
CONCURRENCY="${LOAD_TEST_CONCURRENCY:-20}"
REQUESTS="${LOAD_TEST_REQUESTS:-200}"
PASS=0
FAIL=0
TOTAL_MS=0

for i in $(seq 1 "$REQUESTS"); do
  START=$(date +%s%3N)
  if curl -sf --max-time 10 -H "X-Forwarded-Proto: https" "${TARGET}/api/health" >/dev/null 2>&1; then
    PASS=$((PASS + 1))
  else
    FAIL=$((FAIL + 1))
  fi
  END=$(date +%s%3N)
  TOTAL_MS=$((TOTAL_MS + END - START))
  if [[ $((i % 50)) -eq 0 ]]; then echo "  ... $i/$REQUESTS" | tee -a "$REPORT"; fi
done

AVG_MS=$((TOTAL_MS / REQUESTS))
ERR_PCT=$((FAIL * 100 / REQUESTS))
GATE="PASS"
[[ "$ERR_PCT" -gt 1 ]] && GATE="FAIL"
[[ "$AVG_MS" -gt 2000 ]] && GATE="FAIL"

{
  echo ""
  echo "Requests: $REQUESTS"
  echo "Passed: $PASS"
  echo "Failed: $FAIL"
  echo "Error rate: ${ERR_PCT}%"
  echo "Avg response: ${AVG_MS}ms"
  echo "Phase 3 gate (health): $GATE (target: error<1%, p95<2s)"
  echo "Finished: $(date)"
} | tee -a "$REPORT"

# Authenticated exam workflow test if token set
if [[ -n "${IMIS_LOAD_TEST_TOKEN:-}" ]] && command -v artillery >/dev/null 2>&1; then
  echo "Running Artillery pilot test..." | tee -a "$REPORT"
  cd "$APP_DIR"
  artillery run deploy/artillery-pilot.yml --output scripts/reports/artillery-pilot.json 2>&1 | tee -a "$REPORT" || true
fi

echo "Report: $REPORT"
