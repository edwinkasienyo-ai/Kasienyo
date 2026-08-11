#!/usr/bin/env bash
# Extract only users-table row events from binlog Jul 26
set -euo pipefail
BIN="/var/lib/docker/volumes/imis_imis_db_data/_data/binlog.000034"
RAW="/tmp/users-binlog-raw.txt"
: > "$RAW"

mysqlbinlog --base64-output=DECODE-ROWS -v \
  --start-datetime="2026-07-26 08:58:00" \
  --stop-datetime="2026-07-26 09:15:00" \
  "$BIN" 2>/dev/null > "$RAW"

python3 <<'PY'
import re
from pathlib import Path
text = Path("/tmp/users-binlog-raw.txt").read_text(errors="replace")
blocks = []
cur = []
in_users = False
for line in text.splitlines():
    if "Table_map: `iims_school_system`.`users`" in line:
        in_users = True
        cur = [line]
        continue
    if in_users:
        cur.append(line)
        if line.startswith("# at ") and len(cur) > 3 and "Update_rows" not in cur[1] if len(cur)>1 else False:
            # next event started
            pass
        if line.strip() == "COMMIT/*!*/;" and cur:
            blocks.append("\n".join(cur))
            cur = []
            in_users = False
        elif line.startswith("# at ") and "Table_map:" in line and "users" not in line:
            if cur:
                blocks.append("\n".join(cur))
            cur = []
            in_users = False

# also capture trailing
if cur:
    blocks.append("\n".join(cur))

print(f"Found {len(blocks)} users-table event block(s)\n")
for i, b in enumerate(blocks, 1):
    if not re.search(r"### (UPDATE|INSERT|DELETE)", b):
        continue
    ts = re.search(r"#(\d{6}\s+\d{2}:\d{2}:\d{2})", b)
    print(f"--- block {i} @ {ts.group(1) if ts else '?'} ---")
    for ln in b.splitlines():
        if ln.startswith("#") and "server id" in ln and "Table_map" not in ln and "Update_rows" not in ln and "Write_rows" not in ln:
            print(ln)
        if ln.startswith("###"):
            print(ln)
    print()
PY

echo "=== Joel HOI password unchanged check ==="
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e \
  "SELECT id, username, role, password_last_changed_at, updated_at FROM users WHERE institution_id=3 AND role IN ('HEAD_OF_INSTITUTION','HEAD_OF_INSTITUTION_2');"

echo "=== Wanyama all users password_last_changed_at ==="
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e \
  "SELECT id, username, role, password_last_changed_at, updated_at FROM users WHERE institution_id=4 ORDER BY id;"
