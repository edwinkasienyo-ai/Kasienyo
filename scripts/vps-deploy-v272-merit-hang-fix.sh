#!/bin/sh
set -eu
CONTAINER=imis_app
WEB=/var/www/imis/public

echo "=== v272 merit render + Joel marks entry hang fix ==="
for f in \
  public/js/imis-merit-list-report.js \
  public/js/imis-exam-workflow-pipeline.js \
  public/js/imis-marks-entry-wizard.js \
  public/dashboard.html \
  scripts/audit-et-sel-marks-provenance.js
do
  base=$(basename "$f")
  docker cp "/tmp/$base" "$CONTAINER:/app/$f"
  case "$f" in
    public/*) cp "/tmp/$base" "$WEB/${f#public/}" ;;
  esac
done

docker restart "$CONTAINER"
sleep 8
docker exec "$CONTAINER" node -e "console.log('app up', process.version)" 2>&1 || true

echo "=== ET-SEL batch 56 marks provenance audit ==="
docker exec -w /app "$CONTAINER" node scripts/audit-et-sel-marks-provenance.js --batch-id=56 2>&1 | tail -80

echo "=== G8 Pre-Technical on batch 56 ==="
docker exec -w /app "$CONTAINER" node scripts/audit-et-sel-marks-provenance.js --batch-id=56 --grade=8 --la="Pre-Technical Studies" 2>&1 | tail -30

echo "=== Done v272 ==="
