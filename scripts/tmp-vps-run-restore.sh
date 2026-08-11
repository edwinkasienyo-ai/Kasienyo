#!/bin/sh
set -eu
APP=imis_app
for f in reconcile-csv-marks-joel.js import-g9-from-whole-school-pdf.js import-joel-handwritten-marks-batch83.js vps-g9-process-moderation-batch56.js audit-joel-composite-full.js; do
  docker cp "/tmp/$f" "$APP:/app/scripts/$f"
done
for f in /tmp/joel-handwritten*.json; do
  bn=$(basename "$f")
  docker cp "$f" "$APP:/app/scripts/data/$bn"
done
docker cp /tmp/whole-school-marks-26-27-02-MT-ALL-001.csv "$APP:/app/scripts/data/whole-school-marks-26-27-02-MT-ALL-001.csv" 2>/dev/null || true
test -f /tmp/whole-school-marks.pdf && docker cp /tmp/whole-school-marks.pdf "$APP:/tmp/whole-school-marks.pdf" || true
sed -i 's/\r$//' /tmp/vps-restore-g9-all-grades.sh
bash /tmp/vps-restore-g9-all-grades.sh
