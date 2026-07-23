# Host IMIS Now — Step-by-Step (Non-Technical Friendly)

**Goal:** Get https://www.theimis.com live on your Hostinger VPS (Ubuntu 24.04, 8GB RAM, 2 CPU).

**Your VPS:** `46.202.135.220` (srv1651240.hstgr.cloud)  
**DNS status (2026-05-24):** ✅ Already pointing to this IP — skip DNS wait after deploy.  
**Current live status:** ❌ Not live yet — SSH in and run bootstrap below.

**Time needed:** About 45–90 minutes the first time.

---

## Before you start — gather these

| What | Where to find it |
|------|------------------|
| Hostinger login | Email you used to buy hosting |
| VPS IP address | hPanel → VPS → your server → IP |
| SSH password or key | hPanel → VPS → SSH access |
| Domain | www.theimis.com (already registered) |
| Database password | You will create this in Step 4 |
| JWT secret | Long random string (64+ characters) — use a password manager |

---

## Step 1 — Log in to Hostinger

1. Open https://hpanel.hostinger.com and sign in.
2. Click **VPS** in the left menu.
3. Select your Ubuntu 24.04 server (8GB / 2 vCPU).
4. Your IP is **`46.202.135.220`** (already configured in DNS).

---

## Step 2 — Enable SSH access

1. In VPS panel, open **SSH access** or **Settings**.
2. Turn **SSH on** if it is off.
3. Note the username (often `root` or a user you created).
4. Set or reset the SSH password if needed.

**Windows users:** Use **PuTTY** or Windows Terminal:

```powershell
ssh root@46.202.135.220
```

Type `yes` when asked about fingerprint, then enter your password.

---

## Step 3 — Prepare the server (first time only)

**Fast path — one script does everything** (after project is in `/var/www/imis` and `.env.production` is filled):

```bash
cd /var/www/imis
chmod +x deploy/*.sh
sudo bash deploy/vps-first-boot.sh
```

**Manual path** — copy and paste these commands one block at a time on the VPS:

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y git nginx certbot python3-certbot-nginx mysql-server redis-server
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
sudo npm install -g pm2
sudo mkdir -p /var/www/imis
sudo chown -R $USER:$USER /var/www/imis
```

---

## Step 4 — Copy the project to the VPS

**Option A — Git (recommended if you use GitHub):**

On the VPS:

```bash
cd /var/www/imis
git clone YOUR_REPO_URL .
```

**Option B — Upload from your PC:**

1. Zip the project folder on your PC (exclude `node_modules`).
2. Use **FileZilla** (SFTP) or Hostinger File Manager to upload to `/var/www/imis`.
3. On VPS: `cd /var/www/imis && unzip your-file.zip`

---

## Step 5 — Create the database

On the VPS:

```bash
sudo mysql
```

In the MySQL prompt:

```sql
CREATE DATABASE iims_school_system CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'imis_app'@'localhost' IDENTIFIED BY 'YOUR_STRONG_DB_PASSWORD';
GRANT ALL PRIVILEGES ON iims_school_system.* TO 'imis_app'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

Replace `YOUR_STRONG_DB_PASSWORD` with a real password.

---

## Step 6 — Configure environment secrets

On the VPS:

```bash
cd /var/www/imis
cp .env.production.example .env.production
nano .env.production
```

**Minimum fields to change:**

| Variable | Example |
|----------|---------|
| `JWT_SECRET` | 64+ random characters |
| `DB_PASS` | Your MySQL password from Step 5 |
| `FRONTEND_ORIGIN` | `https://www.theimis.com` |
| `IIMS_BUILD_STAMP` | `rev134-profile-hosting-100` |
| `SUPER_SYSTEM_DEVELOPER_USERNAME` | Your SSD username |
| `SUPER_SYSTEM_DEVELOPER_PASSWORD` | Strong password |
| SMTP / SMS keys | If you use email OTP and SMS |

Save: `Ctrl+O`, Enter, `Ctrl+X`.

Then:

```bash
cp .env.production .env
```

---

## Step 7 — Run the deploy script

```bash
cd /var/www/imis
chmod +x deploy/*.sh
./deploy/hostinger-production-deploy.sh
```

This will:

- Install npm packages
- Start PM2 with 2 workers
- Copy nginx config
- Run a health check on port 5002

If nginx SSL paths fail (certificates not yet created), that is normal — continue to Step 8.

---

## Step 8 — Point DNS to your VPS

1. Hostinger hPanel → **Domains** → **theimis.com** → **DNS / Nameservers**.
2. Add or edit **A records**:

| Type | Name | Points to |
|------|------|-----------|
| A | @ | 46.202.135.220 |
| A | www | 46.202.135.220 |

**Already done (2026-05-24):** DNS resolves `www.theimis.com` → `46.202.135.220`. You can proceed directly to SSL after the app is running.

3. Save. Wait 5–30 minutes for propagation.

Check: https://dnschecker.org — search `www.theimis.com`.

---

## Step 9 — Install SSL certificate

After DNS shows your VPS IP:

```bash
sudo certbot --nginx -d www.theimis.com -d themis.com
```

Follow prompts (enter email, agree to terms). Certbot updates nginx automatically.

Reload nginx:

```bash
sudo nginx -t && sudo systemctl reload nginx
```

---

## Step 10 — Verify the site is live

1. Open **https://www.theimis.com** in your browser.
2. Log in with your Super System Developer account.
3. Open **Profile** → test **Change Password** (Request OTP → enter code → save).
4. Open **https://www.theimis.com/dashboard.html?v=134** and hard refresh (`Ctrl+F5`).

**API check (optional):**

```bash
curl https://www.theimis.com/api/health
curl https://www.theimis.com/api/build-info
```

Expect `"build_stamp":"rev134-profile-hosting-100"`.

---

## Step 11 — Enable automatic health checks and backups (recommended)

```bash
crontab -e
```

Add these lines:

```
*/5 * * * * /var/www/imis/deploy/health-check-cron.sh >> /var/www/imis/logs/health-cron.log 2>&1
0 2 * * * /var/www/imis/deploy/backup-cron.sh >> /var/www/imis/logs/backup-cron.log 2>&1
```

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Site shows "connection refused" | `pm2 status` — if imis is stopped: `pm2 restart imis` |
| 502 Bad Gateway | App not listening: `curl http://127.0.0.1:5002/api/health` |
| SSL error | DNS not propagated yet — wait and rerun certbot |
| OTP not received | Fill SMTP/SMS in `.env.production` or System Configuration |
| Old UI after deploy | Hard refresh: `Ctrl+F5` or add `?v=134` to URL |

---

## Give your developer these 5 steps (short version)

1. SSH to VPS IP with deploy user.
2. `cd /var/www/imis && git pull`
3. Update `.env.production` if needed, then `cp .env.production .env`
4. `./deploy/hostinger-production-deploy.sh`
5. Confirm https://www.theimis.com/api/build-info shows rev134

---

## Need help?

- Full upgrade workflow: **SYSTEM-UPGRADE-GUIDE.md**
- Deploy status tracker: **DEPLOY-STATUS.md**
- Hostinger-specific notes: **HOSTINGER-DEPLOYMENT-GUIDE.md**
