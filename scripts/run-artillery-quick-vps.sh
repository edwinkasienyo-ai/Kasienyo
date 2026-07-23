#!/usr/bin/env bash
set -eu
cd /var/www/imis
OUT="/var/www/imis/reports/artillery-quick-$(date +%Y%m%d-%H%M%S).log"
echo "Artillery quick probe started $(date -Is)" | tee "$OUT"
npx --yes artillery run scripts/artillery-quick-probe.yml 2>&1 | tee -a "$OUT"
echo "Finished $(date -Is) exit=$?" | tee -a "$OUT"
