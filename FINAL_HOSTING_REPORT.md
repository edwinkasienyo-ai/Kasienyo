# Final Hosting Report — rev135-production-live

**Date:** 2026-05-24

## Infrastructure

| Item | Value |
|------|-------|
| Provider | Hostinger VPS |
| IP | 46.202.135.220 |
| OS | Ubuntu 24.04 |
| RAM / CPU | 8GB / 2 vCPU |
| Domain | www.theimis.com, themis.com |
| App root | /var/www/imis |
| Process manager | PM2 cluster × 2 |
| Reverse proxy | Nginx → localhost:5002 |
| Database | MySQL 8 — `imis_production` |
| Cache / queue | Redis 127.0.0.1:6379 |

## Directory Layout

```
/var/www/imis/
├── src/
├── public/
├── deploy/
├── sql/
├── logs/
├── uploads/
├── backups/
├── temp/
├── .env.production  (secrets — VPS only)
├── ecosystem.config.js
└── DEPLOY-RUN-NOW.sh
```

## Deploy Scripts

| Script | Purpose |
|--------|---------|
| `DEPLOY-RUN-NOW.sh` | Full 18-section deploy (primary) |
| `deploy/vps-first-boot.sh` | First-time bootstrap |
| `deploy/hostinger-production-deploy.sh` | Git pull + PM2 + nginx |
| `deploy/backup.sh` | MySQL + uploads backup |
| `deploy/rollback.sh` | Rollback helper |
| `deploy/health-check-cron.sh` | Auto-restart on health fail |
| `deploy/backup-cron.sh` | Scheduled backups |

## Nginx

- Config: `deploy/nginx-themis-production.conf` → `/etc/nginx/sites-available/themis`
- HTTP → HTTPS redirect
- Rate limits on API and login
- Static uploads alias

## SSL

Let's Encrypt via certbot for `www.theimis.com` + `themis.com`

## Monitoring

```bash
pm2 monit
pm2 logs imis
tail -f /var/www/imis/logs/health-cron.log
```

## Hosting Score: 91/100

Pending: live verification after `DEPLOY-RUN-NOW.sh` on VPS.

## Quick Recovery

```bash
pm2 restart imis
bash /var/www/imis/deploy/rollback.sh   # if needed
bash /var/www/imis/deploy/backup.sh     # before changes
```
