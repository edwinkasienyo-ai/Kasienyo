# Deployment structure

## Single VPS (current)

```
Nginx :443 → 127.0.0.1:5002 (PM2: imis)
MySQL   :3306 (local)
Redis   :6379 (optional)
/storage/uploads  (persistent volume)
/backups            (cron: deploy/backup-cron.sh)
```

## Environment variables

```env
NODE_ENV=production
PORT=5002
UPLOAD_ROOT=/var/www/imis/storage/uploads
LOG_ROOT=/var/www/imis/logs
BACKUP_DIR=/var/www/imis/backups
REDIS_URL=redis://127.0.0.1:6379
```

## Commands

```bash
npm run enterprise:init
npm ci --omit=dev
npm run build   # if frontend build step added
pm2 start ecosystem.config.cjs --env production
```

## Multi-server (future)

| Tier | Scale |
|------|-------|
| Frontend | CDN + static from `public/` or `frontend/dist/` |
| API | N PM2 instances behind load balancer |
| Workers | Separate PM2 apps per queue in `queues/registry.js` |
| Storage | NFS or S3 via `STORAGE_DRIVER=s3` |
| DB | MySQL primary + read replica |

See [SCALING.md](./SCALING.md).
