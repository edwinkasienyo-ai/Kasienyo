#!/bin/bash
set -euo pipefail
CONTAINER="${IMIS_CONTAINER:-imis_app}"
APP="/app"
cd /var/www/imis || exit 1

copy_in() {
  for f in "$@"; do
    docker cp "$f" "${CONTAINER}:${APP}/${f}" 2>/dev/null || true
  done
}

run() { docker exec "$CONTAINER" node "$APP/$1" "${@:2}"; }

copy_in \
  scripts/import-g9-composite-session.js \
  scripts/fix-frank-orange-batch56.js \
  scripts/fix-g9-remaining-unmatched-batch56.js \
  scripts/report-g9-unmatched-batch56.js \
  scripts/restore-wanyama-users-and-marks.js \
  scripts/fix-wanyama-staff-login.js \
  scripts/fix-wanyama-user-link.js \
  scripts/data/g9-photo-name-aliases.json \
  scripts/data/g9-english-session1-voy.json \
  scripts/data/g9-kiswahili-session1-voy.json \
  scripts/data/g9-integrated-science-session1-voy.json

echo "=== Frank -> Orange ==="
run scripts/fix-frank-orange-batch56.js

echo "=== Re-import ENG/KIS/INT SCI ==="
run scripts/import-g9-composite-session.js --data=scripts/data/g9-english-session1-voy.json
run scripts/import-g9-composite-session.js --data=scripts/data/g9-kiswahili-session1-voy.json
run scripts/import-g9-composite-session.js --data=scripts/data/g9-integrated-science-session1-voy.json

echo "=== Remaining unmatched fix ==="
run scripts/fix-g9-remaining-unmatched-batch56.js

echo "=== Moderation rebuild ==="
run scripts/import-g9-composite-session.js --data=scripts/data/g9-english-session1-voy.json --rebuild-moderation || true

echo "=== Unmatched report ==="
run scripts/report-g9-unmatched-batch56.js

echo "=== Wanyama users ==="
run scripts/restore-wanyama-users-and-marks.js || true
run scripts/fix-wanyama-user-link.js || true
run scripts/fix-wanyama-staff-login.js || true

echo "=== Done ==="
