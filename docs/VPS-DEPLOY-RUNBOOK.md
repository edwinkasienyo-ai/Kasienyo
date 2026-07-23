# VPS deploy runbook — THE-IMIS

Use this after localhost UAT passes (`npm run enterprise:preflight`, `npm run messaging:preflight`, Requests workflow test).

**VPS IP (from project docs):** `46.202.135.220`  
**App path:** `/var/www/imis`

---

## A. Before you upload (Windows PC)

1. Copy production template:
   ```powershell
   cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
   copy .env.production.example .env.production
   ```
2. Fill `.env.production` (never commit it):
   - `NODE_ENV=production`
   - `JWT_SECRET` — 64+ random chars (`openssl rand -base64 48`)
   - `DB_*` — production MySQL user/password
   - `AT_API_KEY`, `AT_USERNAME`, `AT_FROM` (live: `AFRICASTALKING_SANDBOX=false`)
   - `SMTP_*` or `SENDGRID_*` for email
   - `REDIS_URL=redis://127.0.0.1:6379` (or `redis://redis:6379` in Docker)
   - `FRONTEND_ORIGIN=https://www.theimis.com` (your real domain)
   - `FORCE_HTTPS=true`
3. Verify messaging locally:
   ```powershell
   npm run messaging:preflight
   # optional live send (sandbox number or live phone):
   $env:IMIS_TEST_SMS_PHONE="+2547XXXXXXXX"
   $env:IMIS_TEST_EMAIL="your@email.com"
   npm run messaging:preflight -- --send
   ```

---

## B. Upload to VPS (Windows)

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
.\UPLOAD-AND-DEPLOY.ps1 -UseNativeSsh
```

Or follow `VPS-DEPLOY-STEPS.md` for manual `tar` / `git clone`.

---

## C. On the VPS (SSH or Hostinger Web Terminal)

```bash
cd /var/www/imis
```

### Option 1 — Docker (recommended in VPS-DEPLOY-STEPS.md)

```bash
test -f .env || cp .env.docker.example .env
nano .env   # paste production values; DB_HOST=db, REDIS_URL=redis://redis:6379
bash VPS-FIX-NOW.sh
# or:
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps
curl -s http://127.0.0.1:5002/api/health | head -c 500
curl -s http://127.0.0.1:5002/api/health/messaging | head -c 500
```

### Option 2 — PM2 + MySQL on host (no Docker)

```bash
cd /var/www/imis
cp .env.production .env
chmod 600 .env
npm ci --omit=dev
npm run db:import    # first time only, if schema not loaded
npm run enterprise:init
pm2 start ecosystem.config.js --env production
pm2 save
pm2 startup
```

Install Redis if missing:

```bash
sudo apt update && sudo apt install -y redis-server
sudo systemctl enable redis-server
```

Nginx + SSL (Certbot):

```bash
sudo cp deploy/nginx-themis-production.conf /etc/nginx/sites-available/imis
sudo ln -sf /etc/nginx/sites-available/imis /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d www.theimis.com -d themis.com
```

---

## D. Post-deploy checks

```bash
curl -s https://www.theimis.com/api/health
curl -s https://www.theimis.com/api/health/messaging
curl -s https://www.theimis.com/api/build-info
```

Log in as SSD → **Governance → System Configuration** → confirm SMS/email health.

Test SMS/email (authenticated, SSD):

```bash
# Replace TOKEN and phone/email
curl -X POST https://www.theimis.com/api/health/messaging/test-sms \
  -H "Authorization: Bearer TOKEN" -H "Content-Type: application/json" \
  -d '{"phone":"+2547XXXXXXXX"}'

curl -X POST https://www.theimis.com/api/health/messaging/test-email \
  -H "Authorization: Bearer TOKEN" -H "Content-Type: application/json" \
  -d '{"email":"you@example.com"}'
```

---

## E. Localhost UAT (before go-live)

| Step | Command / action |
|------|------------------|
| Server | `npm start` → http://localhost:5080/ |
| Messaging | `npm run messaging:preflight` |
| Enterprise | `npm run enterprise:preflight` |
| Requests | SSD: Control Centre → Requests — process a test admission/vacancy row |
| Portal | Submit test on `/admission-portal.html` or `/vacancies-portal.html`, track status |

---

## F. Africa's Talking notes

| Mode | `.env` | Behaviour |
|------|--------|-----------|
| Sandbox | `AT_USERNAME=sandbox` or `AFRICASTALKING_SANDBOX=true` | SMS only to numbers you add in [AT sandbox dashboard](https://account.africastalking.com) |
| Live | `AFRICASTALKING_SANDBOX=false`, real `AT_USERNAME`, approved `AT_FROM` | SMS to any valid Kenyan number |

API key can be set as `AT_API_KEY` or `AFRICASTALKING_API_KEY`.

---

## G. Production checklist

- [ ] `NODE_ENV=production`
- [ ] Strong `JWT_SECRET`
- [ ] `REDIS_URL` set
- [ ] `mysqldump` on PATH (backups)
- [ ] SSL + nginx → Node port
- [ ] PM2 or Docker restart policy
- [ ] `AT_*` + email tested with `--send` or dashboard test buttons
- [ ] Firewall: 80/443 only; MySQL not public

---

## H. Quick rollback

```bash
cd /var/www/imis
bash deploy/rollback.sh
# or restore from backups/enterprise-safety-* on PC before upload
```
