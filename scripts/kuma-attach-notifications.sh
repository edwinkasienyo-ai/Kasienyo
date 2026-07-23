#!/usr/bin/env bash
# Attach all active notifications to all monitors (monitor_notification table).
set -euo pipefail

DB="${KUMA_DB:-/var/lib/docker/volumes/uptime-kuma/_data/kuma.db}"

if [[ ! -f "$DB" ]]; then
  echo "Kuma DB not found: $DB"
  exit 1
fi

command -v sqlite3 >/dev/null 2>&1 || apt-get install -y -qq sqlite3

echo "=== Notifications ==="
sqlite3 "$DB" "SELECT id, name, active FROM notification;"

NOTIF_COUNT=$(sqlite3 "$DB" "SELECT COUNT(*) FROM notification WHERE active=1;")
if [[ "$NOTIF_COUNT" -eq 0 ]]; then
  echo "No active notifications. Create one in Kuma: Settings -> Notifications -> Setup Notification"
  exit 1
fi

echo "=== Linking monitors to notifications ==="
sqlite3 "$DB" "
DELETE FROM monitor_notification;
INSERT INTO monitor_notification (monitor_id, notification_id)
SELECT m.id, n.id
FROM monitor m
CROSS JOIN notification n
WHERE n.active = 1 AND m.active = 1;
"

echo "=== Result ==="
sqlite3 "$DB" "
SELECT m.id, m.name, GROUP_CONCAT(n.name) AS notifications
FROM monitor m
LEFT JOIN monitor_notification mn ON mn.monitor_id = m.id
LEFT JOIN notification n ON n.id = mn.notification_id
GROUP BY m.id;
"
