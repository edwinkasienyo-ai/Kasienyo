#!/usr/bin/env bash
# Part D Step 2 — read-only: Wanyama registration window Jul 20 17:00-18:00
set -euo pipefail

BINLOG_DIR="/var/lib/docker/volumes/imis_imis_db_data/_data"
OUT="/tmp/wanyama-jul20-report.txt"
: > "$OUT"

echo "=== Binlog files ===" >> "$OUT"
ls -la "$BINLOG_DIR"/binlog.* 2>/dev/null >> "$OUT" || true

echo "" >> "$OUT"
echo "=== Decoding users INSERT/UPDATE events Jul 20 17:00-18:00 ===" >> "$OUT"

for f in "$BINLOG_DIR"/binlog.*; do
  [ -f "$f" ] || continue
  [[ "$f" == *index* ]] && continue
  echo "--- file: $(basename "$f") ---" >> "$OUT"
  mysqlbinlog --base64-output=DECODE-ROWS -v \
    --start-datetime="2026-07-20 17:00:00" \
    --stop-datetime="2026-07-20 18:00:00" \
    "$f" 2>/dev/null >> "$OUT" || true
done

python3 <<'PY' >> "$OUT"
import re
from pathlib import Path
text = Path("/tmp/wanyama-jul20-report.txt").read_text(errors="replace")

# Find INSERT blocks on users table
inserts = []
updates = []
blocks = re.split(r"(#260\d{3}\s+\d{2}:\d{2}:\d{2}[^\n]*\n)", text)
i = 0
while i < len(blocks):
    if re.match(r"#260\d{3}\s+\d{2}:\d{2}:\d{2}", blocks[i]):
        ts = blocks[i].strip()
        body = blocks[i+1] if i+1 < len(blocks) else ""
        chunk = ts + "\n" + body
        if "Table_map: `iims_school_system`.`users`" not in chunk:
            i += 2
            continue
        if "### INSERT" in chunk or "Write_rows" in chunk:
            uid = re.search(r"###\s+@1=(\d+)", chunk)
            inst = re.search(r"###\s+@2=(\d+)", chunk)
            uname = re.search(r"###\s+@4='([^']*)'", chunk)
            fname = re.search(r"###\s+@3='([^']*)'", chunk)
            role = re.search(r"###\s+@9='([^']*)'", chunk)
            inserts.append({
                "ts": ts,
                "id": uid.group(1) if uid else "?",
                "institution_id": inst.group(1) if inst else "?",
                "username": uname.group(1) if uname else "?",
                "full_name": fname.group(1) if fname else "?",
                "role": role.group(1) if role else "?",
            })
        if "### UPDATE" in chunk and "Update_rows" in chunk:
            uid_w = re.search(r"###\s+WHERE[\s\S]*?###\s+@1=(\d+)", chunk)
            uid_s = re.search(r"###\s+SET[\s\S]*?###\s+@1=(\d+)", chunk)
            inst_w = re.search(r"###\s+WHERE[\s\S]*?###\s+@2=(\d+)", chunk)
            inst_s = re.search(r"###\s+SET[\s\S]*?###\s+@2=(\d+)", chunk)
            uname = re.search(r"###\s+SET[\s\S]*?###\s+@4='([^']*)'", chunk)
            updates.append({
                "ts": ts,
                "id": uid_w.group(1) if uid_w else "?",
                "inst_before": inst_w.group(1) if inst_w else "?",
                "inst_after": inst_s.group(1) if inst_s else "?",
                "username": uname.group(1) if uname else "?",
            })
    i += 1

print("\n=== PARSED USER INSERTS (Jul 20 17:00-18:00) ===")
if not inserts:
    print("(none found in decoded row events)")
else:
    for r in inserts:
        print(f"{r['ts']} | id={r['id']} | inst={r['institution_id']} | user={r['username']} | name={r['full_name']} | role={r['role']}")

print("\n=== PARSED USER UPDATES (Jul 20 17:00-18:00) ===")
if not updates:
    print("(none)")
else:
    for r in updates:
        print(f"{r['ts']} | id={r['id']} | inst {r['inst_before']}->{r['inst_after']} | user={r['username']}")

ids = sorted({r['id'] for r in inserts if r['id'] != '?'})
print("\n=== INSERT ids for DB lookup ===")
print(",".join(ids) if ids else "(none)")
PY

# Current DB state for Jul 20 Wanyama-related users
echo "" >> "$OUT"
echo "=== Institution Wanyama ===" >> "$OUT"
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e \
  "SELECT id, institution_name, institution_code, created_at FROM institutions WHERE institution_code='043/CS/001' OR LOWER(institution_name) LIKE '%wanyama%';" >> "$OUT" 2>&1

echo "" >> "$OUT"
echo "=== All users with created_at Jul 20 ===" >> "$OUT"
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e \
  "SELECT id, institution_id, username, full_name, role, created_at, updated_at FROM users WHERE DATE(created_at)='2026-07-20' ORDER BY created_at;" >> "$OUT" 2>&1

echo "" >> "$OUT"
echo "=== Users updated Jul 20 17:00-18:00 ===" >> "$OUT"
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e \
  "SELECT id, institution_id, username, full_name, role, created_at, updated_at FROM users WHERE updated_at >= '2026-07-20 17:00:00' AND updated_at <= '2026-07-20 18:00:00' ORDER BY updated_at;" >> "$OUT" 2>&1

# If we found insert ids, query them
INSERT_IDS=$(grep "=== INSERT ids for DB lookup ===" -A1 /tmp/wanyama-jul20-report.txt | tail -1 | tr -d ' ')
if [ -n "$INSERT_IDS" ] && [ "$INSERT_IDS" != "(none)" ]; then
  echo "" >> "$OUT"
  echo "=== Current rows for binlog insert ids ===" >> "$OUT"
  docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e \
    "SELECT id, username, institution_id, full_name, role, created_at, updated_at FROM users WHERE id IN ($INSERT_IDS) ORDER BY id;" >> "$OUT" 2>&1

  echo "" >> "$OUT"
  echo "=== Binlog institution_id changes for those ids Jul 21-26 ===" >> "$OUT"
  for f in "$BINLOG_DIR"/binlog.*; do
    [ -f "$f" ] || continue
    [[ "$f" == *index* ]] && continue
    mysqlbinlog --base64-output=DECODE-ROWS -v \
      --start-datetime="2026-07-21 00:00:00" \
      --stop-datetime="2026-07-26 23:59:59" \
      "$f" 2>/dev/null | python3 - "$INSERT_IDS" <<'PY2' >> "$OUT" || true
import sys,re
ids=set(sys.argv[1].split(',')) if len(sys.argv)>1 and sys.argv[1] else set()
text=sys.stdin.read()
for uid in sorted(ids):
    pat=rf"### UPDATE.*?###\s+WHERE.*?@1={uid}.*?### SET"
    for m in re.finditer(pat,text,re.S):
        block=m.group(0)
        ts=re.search(r"#(260\d{3}\s+\d{2}:\d{2}:\d{2})",block)
        ib=re.search(r"WHERE[\s\S]*?@2=(\d+)",block)
        ia=re.search(r"SET[\s\S]*?@2=(\d+)",block)
        un=re.search(r"SET[\s\S]*?@4='([^']*)'",block)
        print(f"{ts.group(1) if ts else '?'} | id={uid} | inst {ib.group(1) if ib else '?'}->{ia.group(1) if ia else '?'} | {un.group(1) if un else '?'}")
PY2
  done
fi

cat "$OUT"
