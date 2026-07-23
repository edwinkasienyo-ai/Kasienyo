#!/usr/bin/env bash
# Log PM2 RSS every 5 minutes for 60 minutes (memory leak check). No app changes.
LOG="/var/www/imis/logs/rss-watch.log"
echo "RSS_WATCH_START $(date -Is)" >> "$LOG"
for i in $(seq 1 12); do
  echo "--- sample $i $(date -Is)" >> "$LOG"
  pm2 list >> "$LOG" 2>&1
  free -h >> "$LOG" 2>&1
  sleep 300
done
echo "RSS_WATCH_END $(date -Is)" >> "$LOG"
