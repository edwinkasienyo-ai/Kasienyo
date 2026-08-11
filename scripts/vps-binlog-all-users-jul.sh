#!/usr/bin/env bash
set -euo pipefail
BIN="/var/lib/docker/volumes/imis_imis_db_data/_data/binlog.000034"
mysqlbinlog --base64-output=DECODE-ROWS -v \
  --start-datetime="2026-07-20 00:00:00" \
  --stop-datetime="2026-07-27 23:59:59" \
  "$BIN" 2>/dev/null > /tmp/users-all-jul.txt

python3 <<'PY'
import re
from pathlib import Path
text = Path("/tmp/users-all-jul.txt").read_text(errors="replace")
# split on users table updates
parts = re.split(r"(#260\d{3}\s+\d{2}:\d{2}:\d{2}[^\n]*\n(?:.*\n)*?Table_map: `iims_school_system`.`users`[^\n]*\n(?:.*\n)*?Update_rows:[^\n]*\n)", text)
events = []
for i in range(1, len(parts), 2):
    header = parts[i]
    body = parts[i+1] if i+1 < len(parts) else ""
    block = header + body
    if "### UPDATE" not in block and "### INSERT" not in block:
        continue
    ts = re.search(r"#(260\d{3}\s+\d{2}:\d{2}:\d{2})", header)
    uid_w = re.search(r"###\s+WHERE\s*\n###\s+@1=(\d+)", block)
    uid_s = re.search(r"###\s+SET\s*\n###\s+@1=(\d+)", block)
    uid = uid_w.group(1) if uid_w else (uid_s.group(1) if uid_s else "?")
    user_w = re.search(r"###\s+@4='([^']*)'", block[block.find("WHERE"):block.find("SET")] if "SET" in block else block)
    user_s = re.search(r"###\s+SET[\s\S]*?###\s+@4='([^']*)'", block)
    ph_w = re.search(r"###\s+@5='(\$2b\$10[^']*)'", block[block.find("WHERE"):block.find("SET")] if "SET" in block else block)
    ph_s = re.search(r"###\s+SET[\s\S]*?###\s+@5='(\$2b\$10[^']*)'", block)
    inst_w = re.search(r"###\s+@2=(\d+)", block[block.find("WHERE"):block.find("SET")] if "SET" in block else block)
    inst_s = re.search(r"###\s+SET[\s\S]*?###\s+@2=(\d+)", block)
    pwd_changed = ph_w and ph_s and ph_w.group(1) != ph_s.group(1)
    events.append({
        "ts": ts.group(1) if ts else "?",
        "id": uid,
        "username": user_s.group(1) if user_s else (user_w.group(1) if user_w else "?"),
        "inst_before": inst_w.group(1) if inst_w else "?",
        "inst_after": inst_s.group(1) if inst_s else "?",
        "pwd_changed": pwd_changed,
        "ph_before": ph_w.group(1)[:30] if ph_w else None,
        "ph_after": ph_s.group(1)[:30] if ph_s else None,
        "kind": "INSERT" if "### INSERT" in block else "UPDATE",
    })

print(f"Total users-table row events Jul 20-27: {len(events)}")
print(f"Events with password_hash change: {sum(1 for e in events if e['pwd_changed'])}\n")
for e in events:
    flag = "PWD-CHANGED" if e["pwd_changed"] else "meta-only"
    print(f"{e['ts']} | id={e['id']} | {e['username']} | inst {e['inst_before']}->{e['inst_after']} | {e['kind']} | {flag}")
    if e['pwd_changed']:
        print(f"  hash: {e['ph_before']}... -> {e['ph_after']}...")
PY

echo ""
echo "=== admin/legacy users ==="
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e \
  "SELECT id, institution_id, username, role, is_active, is_suspended, updated_at FROM users WHERE LOWER(username) IN ('admin','administrator','legacy_admin');"

echo ""
echo "=== demo institutions users ==="
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e \
  "SELECT u.id, i.institution_code, u.username, u.role, u.password_last_changed_at, u.updated_at FROM users u JOIN institutions i ON i.id=u.institution_id WHERE i.institution_code IN ('900/CS/001','901/SS/001') ORDER BY u.updated_at DESC LIMIT 20;"
