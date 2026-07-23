# Production Launch Checklist — rev132-enterprise-final

## DNS (hPanel → Domains → themis.com → DNS / Nameservers)

| Type | Name | Value | TTL |
|------|------|-------|-----|
| **A** | `@` | Your VPS public IP | 3600 |
| **A** | `www` | Your VPS public IP | 3600 |

Optional: CNAME `www` → `themis.com` if your registrar prefers CNAME for www.

Wait 5–30 minutes for propagation, then continue.

## Pre-deploy

- [ ] Copy `.env.production.example` → `.env.production` (never commit secrets)
- [ ] `JWT_SECRET` — 64+ random chars
- [ ] MySQL user/database created; migrations run on first start
- [ ] SMS: `AT_API_KEY` + `AT_USERNAME` (sandbox or live)
- [ ] Email: SendGrid or SMTP configured
- [ ] `REDIS_URL=redis://127.0.0.1:6379` (recommended)
- [ ] `IIMS_BUILD_STAMP=rev132-enterprise-final`

## VPS setup (Ubuntu 24.04)

```bash
sudo bash deploy/hostinger-vps-setup.sh
sudo cp deploy/nginx-themis-production.conf /etc/nginx/sites-available/themis
sudo ln -sf /etc/nginx/sites-available/themis /etc/nginx/sites-enabled/
sudo certbot --nginx -d www.theimis.com -d themis.com
sudo nginx -t && sudo systemctl reload nginx
```

## Deploy / update

```bash
ssh your-user@YOUR_VPS_IP
cd /var/www/imis
chmod +x deploy/hostinger-production-deploy.sh
./deploy/hostinger-production-deploy.sh
```

## Post-deploy verify

- [ ] `curl https://www.theimis.com/api/build-info` → rev132 stamp
- [ ] Login + OTP flow (sandbox number)
- [ ] Dashboard loads `rev132-enterprise-final` — **one** `/api/dashboard/summary` on Network tab
- [ ] Autorefresh: wait 60s idle — refreshes every 30s max
- [ ] **Governance → System Configuration → Upgrade Center**
- [ ] **Academic → Curriculum Management** — upload stub
- [ ] PM2: `pm2 status` — 2 instances online
- [ ] Cron backup: `0 */6 * * * /var/www/imis/deploy/backup.sh >> /var/log/imis-backup.log 2>&1`

## Backup

```bash
bash deploy/backup.sh
```

## Rollback

```bash
bash deploy/rollback.sh 1
```

## Score target

See `ENTERPRISE-FINAL-READINESS.md` — **88/100** production, **CONDITIONAL GO**.
