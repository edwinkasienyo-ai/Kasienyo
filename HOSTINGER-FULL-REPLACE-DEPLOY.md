# Hostinger full replace — localhost → www.theimis.com

**Quick paste:** see **`PASTE-DEPLOY-QUICK.txt`** (Windows PowerShell block → SSH VPS block). Scripts: `PASTE-WINDOWS-DEPLOY-NOW.ps1` + `PASTE-VPS-DEPLOY-NOW.sh`.

**Goal:** Remove the entire current website on Hostinger VPS **46.202.135.220** and replace it with your **localhost** IMIS codebase, including **full Joel Omino institution data**.

| Item | Value |
|------|-------|
| VPS IP | `46.202.135.220` |
| Domain | `https://www.theimis.com` |
| App folder on VPS | `/var/www/imis` |
| Node port (PM2) | `5002` (internal only — Nginx proxies 443 → 5002) |
| Joel Omino | `institution_id = 3`, code `042/CS/001` |
| Key batches | IDs **79**, **80**, **81** |
| Test logins | SSD **`952252`** · Joel Omino teacher **`John2026`** |

**Time:** allow **1–2 hours** (database import alone can take 5–15 minutes).

---

## About those three commands (read this first)

You asked whether to run:

```bash
cd /var/www/imis
echo 'DISABLE_API_RATE_LIMIT=true' >> .env
sudo nginx -t && sudo systemctl reload nginx
pm2 restart all
```

**Yes — but only as the final steps after upload, database import, `.env` merge, `npm install`, and first PM2 start.**  
Do **not** run them on an empty or half-deployed server.

The full sequence ends at **Part J** below. Those three commands are step **J1–J3**.

---

## Choose your stack (30 seconds)

SSH into the VPS and run:

```bash
pm2 list 2>/dev/null; docker ps 2>/dev/null | head -5
```

| You see | Follow |
|---------|--------|
| PM2 process `imis`, no Docker app | **This guide — PM2 path** (Parts A–J) |
| Docker containers `imis`, `nginx`, `db` | Use **Appendix A — Docker path** at the bottom |

Most Hostinger setups for this project use **PM2 + native MySQL**. The commands you quoted assume that layout.

---

# Part A — Before you start (Windows PC)

### A1. Confirm localhost works

1. Open `http://localhost:5002` and log in as **`952252`**.
2. Switch to **Joel Omino Comprehensive School** and confirm dashboard data, exam batches, and marks look correct.
3. Note your local `.env` database settings (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_NAME`).

### A2. Back up locally (do not skip)

Save these on your PC **before** touching the VPS:

| What | Where / how |
|------|-------------|
| Project folder | `C:\Users\PSC-0013\Desktop\BASIC EDUCATION` (already your working copy) |
| Local `.env` | Copy to `C:\Users\PSC-0013\Desktop\imis-local-env-backup.txt` (secrets — never upload) |
| MySQL dump | See **A3** — required for Joel Omino data |
| Uploads (optional) | Zip `uploads\` and `storage\uploads\` if you have institution files/logos |

### A3. Export MySQL from localhost

Database name is usually **`iims_school_system`**.

#### Option 1 — Use existing dump in repo (fastest)

A fresh dump already exists:

```
backups\imis-db-2026-06-25T19-02-51-770Z.sql
deploy\seeds\imis-full-production.sql   ← copy of latest seed for VPS import
```

If you made DB changes **after** that timestamp, create a new dump (Option 2).

#### Option 2 — Laragon MySQL (recommended local setup)

Laragon → **Start All** → MySQL on port **3306**, user `root`, password usually empty.

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
$ts = Get-Date -Format "yyyy-MM-ddTHH-mm-ss"
$out = "backups\imis-db-$ts.sql"
New-Item -ItemType Directory -Force -Path backups | Out-Null

# Laragon mysqldump (adjust version folder if different)
& "C:\laragon\bin\mysql\mysql-8.4.3-winx64\bin\mysqldump.exe" `
  -h 127.0.0.1 -P 3306 -u root `
  --single-transaction --routines --triggers --events `
  --default-character-set=utf8mb4 `
  iims_school_system | Out-File -Encoding utf8 $out

Copy-Item $out "deploy\seeds\imis-full-production.sql" -Force
Write-Host "Dump saved: $out"
```

#### Option 3 — XAMPP

```powershell
& "C:\xampp\mysql\bin\mysqldump.exe" -h 127.0.0.1 -P 3306 -u root `
  --single-transaction --routines --triggers --events `
  --default-character-set=utf8mb4 `
  iims_school_system > "backups\imis-db-manual.sql"
Copy-Item "backups\imis-db-manual.sql" "deploy\seeds\imis-full-production.sql" -Force
```

#### Option 4 — Docker MySQL on Windows (port 3307)

```powershell
$env:MYSQL_PWD = "YOUR_DOCKER_MYSQL_ROOT_PASSWORD"
mysqldump -h 127.0.0.1 -P 3307 -u root `
  --single-transaction --routines --triggers --events `
  --default-character-set=utf8mb4 `
  iims_school_system > "backups\imis-db-docker.sql"
Copy-Item "backups\imis-db-docker.sql" "deploy\seeds\imis-full-production.sql" -Force
```

#### Option 5 — PowerShell backup script

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
$env:DB_HOST="127.0.0.1"; $env:DB_PORT="3306"; $env:DB_USER="root"
$env:DB_PASS=""; $env:DB_NAME="iims_school_system"
powershell -File scripts\backup-db.ps1
# Then copy newest backups\imis-*.sql → deploy\seeds\imis-full-production.sql
```

### A4. Create deploy archive (code only)

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
tar -czf imis-full-replace.tar.gz `
  --exclude=node_modules `
  --exclude=.git `
  --exclude=backups `
  --exclude=.env `
  --exclude=.env.local `
  --exclude=.env.production `
  --exclude=imis-*-deploy.tar.gz `
  --exclude=imis-full-replace.tar.gz `
  .
```

Expected size: roughly **80–150 MB** (without `node_modules`).

---

# Part B — On VPS: stop old site & backup

Open **Hostinger hPanel → VPS → Browser terminal** (or `ssh root@46.202.135.220`).

```bash
set -e
APP_DIR=/var/www/imis
STAMP=$(date -u +%Y%m%dT%H%M%SZ)

# --- Backup secrets & database BEFORE wipe ---
mkdir -p /root/imis-backups/$STAMP
[[ -f $APP_DIR/.env ]] && cp -a $APP_DIR/.env /root/imis-backups/$STAMP/.env
[[ -d $APP_DIR/uploads ]] && tar -czf /root/imis-backups/$STAMP/uploads.tar.gz -C $APP_DIR uploads 2>/dev/null || true

# Backup live MySQL if reachable
if [[ -f $APP_DIR/.env ]]; then
  set -a; source $APP_DIR/.env; set +a
  mysqldump -h "${DB_HOST:-127.0.0.1}" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" \
    > /root/imis-backups/$STAMP/vps-before-replace.sql 2>/dev/null || true
fi

# --- Stop everything serving the old site ---
pm2 stop all 2>/dev/null || true
docker compose -f $APP_DIR/docker-compose.prod.yml down 2>/dev/null || true

# --- Backup then clear old app tree (keeps backup copy) ---
if [[ -d $APP_DIR ]]; then
  tar -czf /root/imis-backups/$STAMP/imis-app-old.tar.gz -C /var/www imis 2>/dev/null || true
  # Remove old code but preserve .env until we merge in Part E
  find $APP_DIR -mindepth 1 -maxdepth 1 ! -name '.env' -exec rm -rf {} +
fi

# Remove Hostinger default page if it still serves old content
rm -rf /var/www/html/* 2>/dev/null || true

mkdir -p $APP_DIR/deploy/seeds $APP_DIR/logs $APP_DIR/uploads $APP_DIR/storage/uploads $APP_DIR/backups
echo "VPS ready for upload. Backups in /root/imis-backups/$STAMP"
```

---

# Part C — Upload from Windows PC

Pick **one** method.

### C1. SCP archive + SQL (simplest)

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
scp imis-full-replace.tar.gz root@46.202.135.220:/tmp/
scp deploy\seeds\imis-full-production.sql root@46.202.135.220:/var/www/imis/deploy/seeds/
```

Enter the VPS root password when prompted.  
Optional uploads: `scp -r uploads root@46.202.135.220:/var/www/imis/`

### C2. WinSCP / FileZilla

| Field | Value |
|-------|-------|
| Host | `46.202.135.220` |
| User | `root` |
| Upload archive to | `/tmp/imis-full-replace.tar.gz` |
| Upload SQL to | `/var/www/imis/deploy/seeds/imis-full-production.sql` |

### C3. Git clone on VPS (if repo is on GitHub)

```bash
cd /var/www
# Only if imis folder was fully removed:
git clone YOUR_GITHUB_REPO_URL imis
cd imis
# Still upload SQL separately — git does not include backups/
```

### C4. Extract archive on VPS

```bash
cd /var/www/imis
tar -xzf /tmp/imis-full-replace.tar.gz -C /var/www/imis
cp /tmp/imis-full-production.sql deploy/seeds/imis-full-production.sql 2>/dev/null || true
rm -f /tmp/imis-full-replace.tar.gz
ls -la deploy/seeds/imis-full-production.sql
```

You should see the SQL file (~30 MB+).

---

# Part D — Database full replace

This replaces **all** VPS data with your localhost dump (Joel Omino institution 3, users, batches 79/80/81, marks, etc.).

### D1. Ensure MySQL database exists

```bash
cd /var/www/imis
# Load backed-up .env if present (from Part B)
[[ -f /root/imis-backups/*/.env ]] && cp -a /root/imis-backups/*/.env .env 2>/dev/null || true

mysql -u root -p <<'SQL'
CREATE DATABASE IF NOT EXISTS iims_school_system
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'imis_app'@'localhost' IDENTIFIED BY 'YOUR_STRONG_DB_PASSWORD';
GRANT ALL PRIVILEGES ON iims_school_system.* TO 'imis_app'@'localhost';
FLUSH PRIVILEGES;
SQL
```

Replace `YOUR_STRONG_DB_PASSWORD` with the password already in your VPS `.env`, or choose a new one and set it in Part E.

### D2. Import full dump (PM2 / native MySQL)

```bash
cd /var/www/imis
set -a; source .env 2>/dev/null; set +a

DB_NAME="${DB_NAME:-iims_school_system}"

echo "Dropping and recreating ${DB_NAME}..."
mysql -u root -p -e "DROP DATABASE IF EXISTS \`${DB_NAME}\`; CREATE DATABASE \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

echo "Importing SQL (5–15 min)..."
mysql -u root -p "${DB_NAME}" < deploy/seeds/imis-full-production.sql
echo "Import finished."
```

**Alternative — restore script** (if `.env` DB credentials are already correct):

```bash
bash deploy/restore.sh deploy/seeds/imis-full-production.sql
```

### D3. Verify Joel Omino data in MySQL

```bash
mysql -u root -p iims_school_system -e "
SELECT id, institution_name, institution_code FROM institutions WHERE id=3;
SELECT id, username, role, institution_id FROM users WHERE username IN ('952252','John2026');
SELECT id, batch_number, grade, term, exam_session, status
  FROM exam_batch_numbers
  WHERE institution_id=3 AND id IN (79,80,81);
SELECT COUNT(*) AS joel_users FROM users WHERE institution_id=3;
"
```

**Expected:**

| Check | Expected |
|-------|----------|
| Institution 3 | `JOEL OMINO COMPREHENSIVE SCHOOL` / `042/CS/001` |
| User `952252` | `SUPER_SYSTEM_DEVELOPER` |
| User `John2026` | Teacher at institution 3 |
| Batches 79, 80, 81 | Three rows for Joel Omino (grades/terms from your local import) |

If batches or marks are missing, re-export from localhost (Part A3) and repeat Part D2.

### D4. Optional — import via Windows script (Docker VPS only)

If the VPS runs **Docker MySQL** (see Appendix A):

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
powershell -File IMPORT-DATA-ONLY.ps1
```

Or on VPS: `bash IMPORT-DATA-NOW.sh`

---

# Part E — Configure `.env` on VPS

**Never upload your Windows `.env`.** Merge production secrets manually.

### E1. Start from template + old VPS backup

```bash
cd /var/www/imis
ENV_BACKUP=$(ls -t /root/imis-backups/*/.env 2>/dev/null | head -1)

if [[ -f "$ENV_BACKUP" ]]; then
  cp -a "$ENV_BACKUP" .env
  echo "Restored previous VPS .env"
else
  cp .env.production.example .env
  echo "Created .env from template — you MUST edit secrets"
fi
chmod 600 .env
nano .env
```

### E2. Required production values

Set or confirm these (keep existing SMTP/Twilio/Africa's Talking keys from old `.env`):

```env
NODE_ENV=production
PORT=5002
HOST=0.0.0.0
APP_URL=https://www.theimis.com
FRONTEND_ORIGIN=https://www.theimis.com
DEBUG=false
LOG_LEVEL=error

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=imis_app
DB_PASS=YOUR_DB_PASSWORD
DB_NAME=iims_school_system
DB_CONNECTION_LIMIT=10

JWT_SECRET=KEEP_EXISTING_OR_GENERATE_64_CHAR_RANDOM

SUPER_SYSTEM_DEVELOPER_USERNAME=952252
# SUPER_SYSTEM_DEVELOPER_PASSWORD= only if seeding fresh; imported DB has hashed passwords

FORCE_HTTPS=true
ENABLE_CSP=true
IIMS_APPROVAL_GATE=true

# Critical — prevents HTTP 429 on login/dashboard polling
DISABLE_API_RATE_LIMIT=true
RATE_LIMIT_API_MAX=100000

# Keep from old VPS .env (do not blank these):
# SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM
# AT_API_KEY, AT_USERNAME, AT_FROM
# TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM
# REDIS_URL=redis://127.0.0.1:6379   (if Redis installed)
```

### E3. Merge rule

- **Add** missing keys from `.env.production.example`.
- **Never delete** existing SMTP/SMS/JWT/DB keys from the backed-up VPS `.env`.
- If `DISABLE_API_RATE_LIMIT` already exists, set it to `true` instead of duplicating:

```bash
cd /var/www/imis
grep -q '^DISABLE_API_RATE_LIMIT=' .env \
  && sed -i 's/^DISABLE_API_RATE_LIMIT=.*/DISABLE_API_RATE_LIMIT=true/' .env \
  || echo 'DISABLE_API_RATE_LIMIT=true' >> .env
```

---

# Part F — Install & start (PM2)

```bash
cd /var/www/imis
node -v    # expect v20.x
npm -v

npm install --omit=dev
mkdir -p logs uploads storage/uploads backups

pm2 delete imis 2>/dev/null || true
pm2 start ecosystem.config.js --env production
pm2 save
pm2 startup   # run the command it prints once, then: pm2 save
```

Check Node is listening:

```bash
curl -s http://127.0.0.1:5002/api/health | head -c 500
pm2 status
pm2 logs imis --lines 30
```

Fix any `DB connection` errors in `.env` before continuing.

---

# Part G — Nginx & SSL

### G1. Install Nginx config (PM2 → port 5002)

```bash
cd /var/www/imis
rm -f /etc/nginx/sites-enabled/default
cp deploy/nginx-themis-production.conf /etc/nginx/sites-available/themis.com
ln -sf /etc/nginx/sites-available/themis.com /etc/nginx/sites-enabled/themis.com
nginx -t
systemctl reload nginx
```

This config proxies `https://www.theimis.com` → `http://127.0.0.1:5002`.

### G2. SSL certificate (if not already installed)

```bash
apt install -y certbot python3-certbot-nginx
certbot --nginx -d www.theimis.com -d themis.com
nginx -t && systemctl reload nginx
```

Or use **Hostinger hPanel → SSL** for `www.theimis.com`.

### G3. DNS check

| Type | Name | Points to |
|------|------|-----------|
| A | `@` | `46.202.135.220` |
| A | `www` | `46.202.135.220` |

---

# Part H — Verify checklist

Run after Part J final restart.

### H1. Server checks

```bash
curl -I https://www.theimis.com/api/health
pm2 status
# Memory should stay under ~400 MB for single imis process
```

### H2. Browser checks

Hard refresh: **Ctrl+F5** on every test.

| # | Test | Pass criteria |
|---|------|---------------|
| 1 | Open `https://www.theimis.com` | Login page loads, no 502/504 |
| 2 | Login **`952252`** | No **HTTP 429** errors in browser Network tab |
| 3 | SSD dashboard | Enterprise modules visible |
| 4 | Switch to **Joel Omino** (institution 3) | Real learner/staff counts (not empty demo) |
| 5 | Examination → batches | Batches **79**, **80**, **81** visible |
| 6 | Login **`John2026`** (Joel Omino teacher) | Teachers dashboard / granted modules |
| 7 | Marks entry / merit list | Existing marks from local import appear |
| 8 | OTP (optional) | SMS/email works if SMTP/AT keys set in `.env` |

### H3. SQL spot-check (if UI looks empty)

```bash
mysql -u root -p iims_school_system -e "
SELECT COUNT(*) AS marks FROM exam_marks WHERE institution_id=3;
SELECT COUNT(*) AS learners FROM learners WHERE institution_id=3;
"
```

---

# Part I — What NOT to upload

| Exclude | Reason |
|---------|--------|
| `node_modules/` | Reinstall on VPS with `npm install --omit=dev` |
| `.env`, `.env.local`, `.env.production` | Secrets — merge manually on VPS (Part E) |
| `backups/*.sql` inside tar | Upload SQL separately to `deploy/seeds/` (already excluded by tar command) |
| `.git/` | Optional — omit to shrink archive |
| `imis-*-deploy.tar.gz` | Old deploy artifacts |
| Windows `%TEMP%`, `~$*.docx` | Junk from Word/temp |

**Do upload:** `deploy/seeds/imis-full-production.sql` (via scp), all `src/`, `public/`, `scripts/`, `ecosystem.config.js`, `deploy/nginx-*.conf`.

---

# Part J — Final steps (your three commands — run LAST)

Only after Parts C–I succeed:

```bash
cd /var/www/imis

# J1 — Ensure rate limiter is off (safe to run twice)
grep -q '^DISABLE_API_RATE_LIMIT=' .env \
  && sed -i 's/^DISABLE_API_RATE_LIMIT=.*/DISABLE_API_RATE_LIMIT=true/' .env \
  || echo 'DISABLE_API_RATE_LIMIT=true' >> .env

# J2 — Reload Nginx
sudo nginx -t && sudo systemctl reload nginx

# J3 — Restart app
pm2 restart all
pm2 save
```

Then repeat **Part H** verification.

---

# Rollback (if something goes wrong)

```bash
STAMP=YOUR_BACKUP_FOLDER   # under /root/imis-backups/
cp /root/imis-backups/$STAMP/.env /var/www/imis/.env
mysql -u root -p iims_school_system < /root/imis-backups/$STAMP/vps-before-replace.sql
tar -xzf /root/imis-backups/$STAMP/imis-app-old.tar.gz -C /var/www
cd /var/www/imis && pm2 restart all
```

---

# Appendix A — Docker path (if `docker ps` shows IMIS containers)

If the VPS already runs Docker (`docker-compose.prod.yml`):

1. Skip PM2 Parts F/J — use `bash HOSTINGER-REPLACE-ALL.sh` after upload instead.
2. Nginx config: `deploy/nginx-host-ssl-proxy.conf` (proxies to Docker nginx on `:8080`).
3. Database import: `bash IMPORT-DATA-NOW.sh` or `powershell IMPORT-DATA-ONLY.ps1` from Windows.
4. `.env` uses `DB_HOST=db`, `REDIS_URL=redis://redis:6379` — see `.env.docker.example`.
5. Restart: `docker compose -f docker-compose.prod.yml up -d --build`

See also: `HOSTINGER-MANUAL-DEPLOY-NOW.md`, `HOSTINGER-REPLACE-ALL.sh`.

---

# Appendix B — Joel Omino npm scripts (local only, not needed if SQL import worked)

If you ever need to rebuild Joel Omino data locally before exporting again:

```powershell
npm run joel-omino:import
npm run joel-omino:verify
npm run joel-omino:seed-midterm2-batches
```

Then re-run Part A3 mysqldump and repeat Parts C–D on VPS.

---

# Related docs

| File | Purpose |
|------|---------|
| `DEPLOY.md` | Ongoing PM2 deploy checklist |
| `HOSTINGER-DEPLOYMENT-GUIDE.md` | First-time VPS setup |
| `HOSTINGER-MANUAL-DEPLOY-NOW.md` | Docker replace shortcut |
| `IMPORT-DATA-ONLY.ps1` | Upload + import SQL from Windows |
| `deploy/restore.sh` | PM2 MySQL restore helper |
| `LARAGON-DEV-GUIDE.md` | Local Windows MySQL setup |

**Support:** support@theimis.com
