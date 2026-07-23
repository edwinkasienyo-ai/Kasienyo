#!/usr/bin/env bash
set -euo pipefail
DB=/var/lib/docker/volumes/uptime-kuma/_data/kuma.db
echo "=== Notifications ==="
sqlite3 "$DB" "SELECT id, name, active FROM notification;"
echo "=== Monitors ==="
sqlite3 "$DB" "SELECT id, name, type FROM monitor;"
echo "=== Monitor-Notification links ==="
sqlite3 "$DB" "SELECT m.name, n.name FROM monitor_notification mn JOIN monitor m ON m.id=mn.monitor_id JOIN notification n ON n.id=mn.notification_id;"
