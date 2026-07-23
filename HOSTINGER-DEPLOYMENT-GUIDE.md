# Hostinger Deployment Guide — www.theimis.com

**Build:** `rev119-production-hostinger`  
**Stack:** Node.js 20 + Express + MySQL + vanilla JS (`public/`)  
**Recommended plan:** **VPS** (Node.js requires a long-running process; shared hosting without Node support will not work)

---

## Before you start

| Item | Recommendation |
|------|----------------|
| Hostinger product | **KVM VPS** (1 GB RAM minimum; 2 GB preferred) or **Cloud Startup** with Node.js |
| Domain | `themis.com` / `www.theimis.com` pointed to VPS IP |
| OS | Ubuntu 22.04 LTS (Hostinger VPS template) |
| Ports | **5002** internal (Node), **80/443** public (Nginx) |

---

## Part 1 — hPanel setup (VPS)

### 1.1 Order / open VPS

1. Log in to [Hostinger hPanel](https://hpanel.hostinger.com).
2. Go to **VPS** → select your server → note the **public IP address**.
3. Under **Settings → SSH keys**, add your public SSH key (recommended) or note the root password from the welcome email.

### 1.2 DNS (hPanel → Domains → DNS / Nameservers)

| Type | Name | Points to | TTL |
|------|------|-----------|-----|
| A | `@` | Your VPS IP | 300 |
| A | `www` | Your VPS IP | 300 |

Wait 5–30 minutes for propagation. Verify: `ping www.theimis.com`.

### 1.3 Firewall (hPanel VPS firewall or UFW)

Allow:

- **22** (SSH)
- **80** (HTTP — Let's Encrypt)
- **443** (HTTPS)

Do **not** expose port **5002** publicly — Nginx proxies to it locally.

---

## Part 2 — SSH first login

```bash
ssh root@YOUR_VPS_IP
# or: ssh ubuntu@YOUR_VPS_IP
```

Update system:

```bash
apt update && apt upgrade -y
```

---

## Part 3 — Install Node.js 20, MySQL, Nginx, PM2

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs nginx mysql-server git
npm install -g pm2
node -v   # expect v20.x
```

Secure MySQL:

```bash
mysql_secure_installation
```

Create database:

```sql
mysql -u root -p
CREATE DATABASE iims_school_system CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'imis_app'@'localhost' IDENTIFIED BY 'STRONG_PASSWORD_HERE';
GRANT ALL PRIVILEGES ON iims_school_system.* TO 'imis_app'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

---

## Part 4 — Upload application

### What to upload

Upload the project folder **except**:

| Exclude | Reason |
|---------|--------|
| `node_modules/` | Reinstall on server with `npm ci` |
| `.env` / `.env.production` | Create on server only — never commit secrets |
| `backups/*.json` | Local dev backups |
| `.git/` | Optional — or clone via git instead |

### Option A — Git (recommended)

```bash
cd /var/www
git clone YOUR_REPO_URL imis
cd imis
```

### Option B — ZIP via File Manager / SFTP

1. hPanel → **Files** (or use FileZilla SFTP to `/var/www/imis`).
2. Upload project ZIP, extract.
3. Do **not** upload `node_modules` or `.env`.

---

## Part 5 — Environment variables

```bash
cd /var/www/imis
cp .env.production.example .env.production
nano .env.production
```

**Required variables (exact names):**

```env
NODE_ENV=production
PORT=5002
FRONTEND_ORIGIN=https://www.theimis.com
IIMS_BUILD_STAMP=ui-deploy-rev119-production-hostinger
JWT_SECRET=CHANGE_ME_64_PLUS_RANDOM_CHARS
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=imis_app
DB_PASS=YOUR_DB_PASSWORD
DB_NAME=iims_school_system
FORCE_HTTPS=true
ENABLE_CSP=true
IMIS_LOGIN_REQUIRE_OTP=true
OTP_CHANNEL=sms_email
BACKUP_ENABLED=true
THREAT_MONITOR_ENABLED=true
```

Link for Node (PM2 reads `.env` from cwd):

```bash
cp .env.production .env
```

---

## Part 6 — Install and start

```bash
cd /var/www/imis
npm ci --omit=dev
mkdir -p logs uploads backups uploads/templates uploads/tmp
pm2 start ecosystem.config.js --env production
pm2 save
pm2 startup
# Run the command PM2 prints, then:
pm2 save
```

Verify:

```bash
curl -s http://127.0.0.1:5002/api/health | head
curl -s http://127.0.0.1:5002/api/build-info
```

Expect `ui-deploy-rev119-production-hostinger`.

---

## Part 7 — Nginx reverse proxy

```bash
cp /var/www/imis/deploy/nginx-themis.conf.sample /etc/nginx/sites-available/themis.com
ln -sf /etc/nginx/sites-available/themis.com /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
```

---

## Part 8 — SSL (Let's Encrypt via Hostinger or Certbot)

```bash
apt install -y certbot python3-certbot-nginx
certbot --nginx -d www.theimis.com -d themis.com
```

Hostinger alternative: hPanel → **SSL** → install free SSL for `www.theimis.com`.

---

## Part 9 — Post-deploy checklist

1. Open `https://www.theimis.com` — login page loads.
2. Hard refresh dashboard (**Ctrl+F5**) — bundle `dash-bundle-rev119-production-hostinger`.
3. SSD login → **Governance → Live Configuration** — save SMTP/SMS settings.
4. `GET https://www.theimis.com/api/health` → `status: ok`.
5. Send test OTP / SMS from Live Configuration.
6. `pm2 logs imis` — no crash loop.

---

## Low-memory VPS (512 MB – 1 GB)

| Setting | Value |
|---------|-------|
| PM2 `max_memory_restart` | `512M` (already in `ecosystem.config.js`) |
| MySQL | `innodb_buffer_pool_size=128M` in `/etc/mysql/mysql.conf.d/mysqld.cnf` |
| Swap | Add 1 GB swap if RAM ≤ 1 GB: `fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile` |
| Node | Single PM2 instance (`instances: 1`) — do not cluster on 512 MB |

---

## Quick restart after code update

```bash
cd /var/www/imis
git pull   # or re-upload changed files
npm ci --omit=dev
npm run restart
pm2 save
```

Or use the automated script: `bash deploy/hostinger-setup.sh` (see script header for modes).

---

## Support

- Live config (no redeploy): **HOSTING-LIVE-UPDATES.md**
- Production audit: **PRODUCTION-READINESS-REPORT.md**
- Security simulation: **HOSTILE-SIMULATION-REPORT.md**
