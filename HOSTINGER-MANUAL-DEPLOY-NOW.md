# Hostinger manual deploy — replace www.theimis.com NOW

**Automated deploy from Windows failed:** SSH needs a password or SSH key (`Permission denied (publickey,password)`).  
**Live site still shows old build** until you complete the steps below.

---

## Step 1 — Upload archive (Windows → VPS)

On your PC:

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
# Creates imis-rev200-deploy.tar.gz (~120 MB) if missing:
tar -czf imis-rev200-deploy.tar.gz --exclude=node_modules --exclude=.git --exclude=backups --exclude=.env --exclude=.env.production --exclude=imis-*-deploy.tar.gz .
```

Upload `imis-rev200-deploy.tar.gz` to the VPS **`/tmp/`** folder using **one** of:

- **Hostinger hPanel → VPS → File Manager** → upload to `/tmp/`
- **WinSCP / FileZilla:** host `46.202.135.220`, user `root`, upload to `/tmp/imis-rev200-deploy.tar.gz`
- **PowerShell SCP** (enter VPS root password when prompted):
  ```powershell
  scp ".\imis-rev200-deploy.tar.gz" root@46.202.135.220:/tmp/imis-rev200-deploy.tar.gz
  ```

Optional: add SSH key in hPanel → VPS → SSH keys, then:
```powershell
.\UPLOAD-AND-DEPLOY.ps1 -UseNativeSsh -IdentityFile "$env:USERPROFILE\.ssh\id_ed25519"
```

---

## Step 2 — Run replace on VPS (Web Terminal)

Hostinger → **VPS → Browser terminal** (root). Paste **all** of `PASTE-HOSTINGER-REPLACE-NOW.txt`, or:

```bash
set -e
APP_DIR=/var/www/imis
ARCHIVE=/tmp/imis-rev200-deploy.tar.gz
mkdir -p "$APP_DIR"
tar -xzf "$ARCHIVE" -C "$APP_DIR"
rm -f "$ARCHIVE"
cd "$APP_DIR"
chmod +x HOSTINGER-REPLACE-ALL.sh VPS-FIX-NOW.sh FIX-STATIC-ASSETS.sh
bash HOSTINGER-REPLACE-ALL.sh
```

This script:
- Backs up existing `.env` (keeps DB passwords, JWT, AT/SMTP keys)
- Clears old `/var/www/html` Hostinger default content
- Stops PM2 / old Docker app (keeps MySQL volume)
- Sets `NODE_ENV=production`, `REDIS_URL=redis://redis:6379`
- Rebuilds Docker stack with **current BASIC EDUCATION** code

---

## Step 3 — Verify

On VPS:

```bash
curl -s http://127.0.0.1/api/health | head -c 400
curl -s http://127.0.0.1/api/health/messaging | head -c 400
docker ps
```

In browser:

- https://www.theimis.com/
- https://www.theimis.com/api/health — expect `"build_stamp":"rev200-hostinger-replace"` (or newer)

**SMS/email on VPS:** edit `/var/www/imis/.env` with production `AT_*` (live, not sandbox) and `SMTP_*`, then:

```bash
cd /var/www/imis && docker compose -f docker-compose.prod.yml up -d --build app
```

---

## If something fails

```bash
cd /var/www/imis
docker compose -f docker-compose.prod.yml logs app --tail 80
bash FIX-502-NOW.sh
bash FIX-STATIC-ASSETS.sh
```

Log: `/var/www/imis/logs/hostinger-replace.log`
