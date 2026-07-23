#!/bin/bash
# Tune MySQL on IMIS VPS (8GB RAM). Run as root on the server.
# Usage: sudo bash scripts/tune-mysql-vps.sh

set -euo pipefail

RAM_MB=$(free -m | awk '/^Mem:/{print $2}')
BUFFER_MB=$(( RAM_MB * 60 / 100 ))
if [ "$BUFFER_MB" -gt 5120 ]; then BUFFER_MB=5120; fi
if [ "$BUFFER_MB" -lt 512 ]; then BUFFER_MB=512; fi

CONF=""
for f in /etc/mysql/mysql.conf.d/mysqld.cnf /etc/mysql/my.cnf /etc/my.cnf; do
  if [ -f "$f" ]; then CONF="$f"; break; fi
done

if [ -z "$CONF" ]; then
  echo "MySQL config not found."
  exit 1
fi

MARKER="# IMIS performance tuning"
if grep -q "$MARKER" "$CONF" 2>/dev/null; then
  echo "IMIS tuning block already present in $CONF"
else
  cat >> "$CONF" <<EOF

$MARKER
innodb_buffer_pool_size = ${BUFFER_MB}M
innodb_buffer_pool_instances = 4
max_connections = 500
wait_timeout = 600
interactive_timeout = 600
innodb_flush_log_at_trx_commit = 2
innodb_flush_method = O_DIRECT
sort_buffer_size = 4M
join_buffer_size = 4M
read_buffer_size = 2M
read_rnd_buffer_size = 4M
table_open_cache = 4000
slow_query_log = 1
long_query_time = 1
EOF
  echo "Appended tuning to $CONF (buffer pool ${BUFFER_MB}M)"
fi

systemctl restart mysql
mysql -e "SHOW VARIABLES LIKE 'innodb_buffer_pool_size'; SHOW VARIABLES LIKE 'sort_buffer_size'; SHOW VARIABLES LIKE 'max_connections';"
echo "MySQL restarted."
