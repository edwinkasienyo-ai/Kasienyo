#!/usr/bin/env bash
# Merge messaging.partial.env into /var/www/imis/.env (preserves other keys).
set -euo pipefail
ROOT="${IMIS_ROOT:-/var/www/imis}"
PARTIAL="${ROOT}/messaging.partial.env"
ENV_FILE="${ROOT}/.env"

if [[ ! -f "$PARTIAL" ]]; then
  echo "[merge-messaging] ERROR: $PARTIAL not found"
  exit 1
fi
if [[ ! -f "$ENV_FILE" ]]; then
  echo "[merge-messaging] ERROR: $ENV_FILE not found"
  exit 1
fi

python3 <<'PY'
import pathlib
root = pathlib.Path("/var/www/imis")
partial = root / "messaging.partial.env"
env_path = root / ".env"

def read_no_bom(path):
    raw = path.read_bytes()
    if raw.startswith(b"\xef\xbb\xbf"):
        raw = raw[3:]
    return raw.decode("utf-8", errors="replace")

def clean_key(k):
    return k.strip().lstrip("\ufeff").strip()

def parse_lines(text):
    out = {}
    for line in text.splitlines():
        s = line.strip()
        if not s or s.startswith("#") or "=" not in s:
            continue
        k, v = s.split("=", 1)
        out[clean_key(k)] = v
    return out

updates = parse_lines(read_no_bom(partial))
lines = read_no_bom(env_path).splitlines()
seen = set()
new_lines = []
for line in lines:
    stripped = line.strip()
    if stripped.startswith("\ufeff"):
        line = stripped.lstrip("\ufeff")
    if "=" in line and not line.strip().startswith("#"):
        k = clean_key(line.split("=", 1)[0])
        if k in updates:
            new_lines.append(f"{k}={updates[k]}")
            seen.add(k)
            continue
    new_lines.append(line)
for k, v in updates.items():
    if k not in seen:
        new_lines.append(f"{k}={v}")
# UTF-8 without BOM (Docker Compose rejects BOM in .env)
env_path.write_bytes(("\n".join(new_lines) + "\n").encode("utf-8"))
print(f"[merge-messaging] Updated {len(updates)} keys in .env (no BOM)")
PY

chmod 600 "$ENV_FILE"
rm -f "$PARTIAL"
echo "[merge-messaging] Recreating app to load new .env (restart is not enough)..."
cd "$ROOT"
docker compose -f docker-compose.prod.yml up -d --force-recreate app
sleep 45
echo "[merge-messaging] Container SMTP_HOST=$(docker exec imis_app printenv SMTP_HOST 2>/dev/null || echo MISSING)"
echo "[merge-messaging] Health:"
curl -sS "http://127.0.0.1:8080/api/health/messaging" | head -c 1200 || true
echo ""
