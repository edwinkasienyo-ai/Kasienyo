# Rollback

## Application code

```bash
cd /var/www/imis
bash deploy/rollback.sh 1
```

## Full system (code + DB + uploads)

1. Stop PM2: `pm2 stop all`
2. Restore DB from `backups/imis-db-*.sql`
3. Extract uploads archive into `storage/uploads` and `uploads/`
4. Restore `.env` from backup
5. `pm2 start ecosystem.config.cjs --env production`

See `deploy/enterprise-full-backup.sh` and [THE-IMIS-FULL-REPLACEMENT-DEPLOY.md](../THE-IMIS-FULL-REPLACEMENT-DEPLOY.md).

## Enterprise layout only

If new folders cause issues, set:

```env
UPLOAD_ROOT=/var/www/imis/uploads
```

Restart PM2 — app reads legacy path via `config/paths.js`.
