#!/bin/bash
set -euo pipefail
CONTAINER="${IMIS_CONTAINER:-imis_app}"
APP="/app"
cd /var/www/imis || exit 1
PDF="${G9_PDF_PATH:-/var/www/imis/uploads/marks-photo-grade-9.pdf}"

copy_in() {
  for f in "$@"; do
    docker cp "$f" "${CONTAINER}:${APP}/${f}" 2>/dev/null || true
  done
}

run() { docker exec "$CONTAINER" node "$APP/$1" "${@:2}"; }

copy_in \
  src/utils/markRounding.js \
  src/utils/batchNumberFormat.js \
  scripts/import-g9-composite-session.js \
  scripts/import-g9-pdf-non-composite.js \
  scripts/report-g9-comprehensive-merit.js \
  scripts/fix-frank-orange-batch56.js \
  scripts/fix-g9-remaining-unmatched-batch56.js \
  scripts/report-g9-unmatched-batch56.js \
  scripts/data/g9-photo-name-aliases.json \
  scripts/data/g9-english-session1-voy.json \
  scripts/data/g9-kiswahili-session1-voy.json \
  scripts/data/g9-integrated-science-session1-voy.json

echo "=== Frank -> Orange ==="
run scripts/fix-frank-orange-batch56.js

echo "=== Re-import ENG/KIS/INT SCI (photo authority, whole marks) ==="
run scripts/import-g9-composite-session.js --data=scripts/data/g9-english-session1-voy.json
run scripts/import-g9-composite-session.js --data=scripts/data/g9-kiswahili-session1-voy.json
run scripts/import-g9-composite-session.js --data=scripts/data/g9-integrated-science-session1-voy.json

echo "=== Remaining unmatched fix ==="
run scripts/fix-g9-remaining-unmatched-batch56.js

if [ -f "$PDF" ]; then
  echo "=== PDF non-composite areas (Math, Agri, SST, CRE, CA, Pre-Tech) ==="
  run scripts/import-g9-pdf-non-composite.js --pdf="$PDF" --overwrite || true
else
  echo "=== PDF skip (not found at $PDF) ==="
fi

echo "=== Moderation + merit rebuild ==="
run scripts/import-g9-composite-session.js --data=scripts/data/g9-kiswahili-session1-voy.json --rebuild-moderation || true

echo "=== Unmatched report ==="
run scripts/report-g9-unmatched-batch56.js

echo "=== Comprehensive merit table ==="
run scripts/report-g9-comprehensive-merit.js

echo "=== Done ==="
