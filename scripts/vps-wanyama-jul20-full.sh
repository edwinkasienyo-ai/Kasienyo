#!/usr/bin/env bash
set -euo pipefail
BINLOG_DIR="/var/lib/docker/volumes/imis_imis_db_data/_data"

echo "=== Users touched on Jul 20 (any time) ==="
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e \
  "SELECT id, institution_id, username, full_name, role, created_at, updated_at FROM users WHERE DATE(created_at)='2026-07-20' OR DATE(updated_at)='2026-07-20' ORDER BY updated_at;"

echo ""
echo "=== Institution 4 users (current) ==="
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e \
  "SELECT id, username, full_name, role, created_at, updated_at FROM users WHERE institution_id=4 ORDER BY id;"

echo ""
echo "=== Decode users events full Jul 20 ==="
for f in "$BINLOG_DIR"/binlog.*; do
  [ -f "$f" ] || continue
  [[ "$f" == *index* ]] && continue
  mysqlbinlog --base64-output=DECODE-ROWS -v \
    --start-datetime="2026-07-20 00:00:00" \
    --stop-datetime="2026-07-20 23:59:59" \
    "$f" 2>/dev/null
done > /tmp/jul20-full.txt

python3 <<'PY'
import re
from pathlib import Path
text = Path("/tmp/jul20-full.txt").read_text(errors="replace")
events = []
for m in re.finditer(
    r"(#260720\s+(\d{2}:\d{2}:\d{2})[^\n]*\n(?:.*\n)*?Table_map: `iims_school_system`.`users`[^\n]*\n(?:.*\n)*?(?:Write_rows|Update_rows)[^\n]*\n((?:###[^\n]*\n)+))",
    text,
):
    ts = m.group(1)
    block = m.group(3)
    kind = "INSERT" if "INSERT" in block or "Write_rows" in m.group(0) else "UPDATE"
    if "### INSERT" in block or "Write_rows" in m.group(0):
        kind = "INSERT"
    uid = re.search(r"###\s+@1=(\d+)", block)
    inst = re.search(r"###\s+@2=(\d+)", block)
    uname = re.search(r"###\s+@4='([^']*)'", block)
    fname = re.search(r"###\s+@3='([^']*)'", block)
    role = re.search(r"###\s+@9='([^']*)'", block)
    if kind == "UPDATE":
        inst_w = re.search(r"###\s+WHERE[\s\S]*?@2=(\d+)", block)
        inst_s = re.search(r"###\s+SET[\s\S]*?@2=(\d+)", block)
        events.append((ts, kind, uid.group(1) if uid else "?", inst_w.group(1) if inst_w else "?", inst_s.group(1) if inst_s else "?", uname.group(1) if uname else "?", fname.group(1) if fname else "?", role.group(1) if role else "?"))
    else:
        events.append((ts, kind, uid.group(1) if uid else "?", inst.group(1) if inst else "?", "-", uname.group(1) if uname else "?", fname.group(1) if fname else "?", role.group(1) if role else "?"))

print(f"users-table row events on Jul 20: {len(events)}")
for e in events:
    print(f"{e[0]} | {e[1]} | id={e[2]} | inst={e[3]}->{e[4]} | user={e[5]} | name={e[6]} | role={e[7]}")

ids = sorted({e[2] for e in events if e[2] != "?"})
print("\nids:", ",".join(ids) if ids else "(none)")
PY

echo ""
echo "=== institution INSERT Jul 20 ==="
grep -E "institutions|WANYAMA|043/CS" /tmp/jul20-full.txt | head -30 || true
