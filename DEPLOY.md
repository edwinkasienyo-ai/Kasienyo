# IMIS VPS Deployment Checklist

Target host: **46.202.135.220** (Hostinger VPS, 2 vCPU / 8 GB RAM)

> **Full site replace (localhost → live):** see **[HOSTINGER-FULL-REPLACE-DEPLOY.md](./HOSTINGER-FULL-REPLACE-DEPLOY.md)** — stop old site, upload codebase, import Joel Omino DB, merge `.env`, PM2 + Nginx, final `DISABLE_API_RATE_LIMIT` steps.

## Pre-deploy (local)

- [ ] Run tests / smoke login on localhost
- [ ] Copy `.env.example` → `.env` on VPS (never commit `.env`)
- [ ] Set production values (see Environment below)
- [ ] `npm install` (includes `express-rate-limit`)
- [ ] Optional: reset HOI module grants after policy change:
  ```bash
  node scripts/revoke-hoi-module-grants.js
  ```

## Upload / sync

- [ ] Sync project to VPS (git pull, rsync, or SFTP)
- [ ] Ensure `uploads/`, `backups/`, and `logs/` exist and are writable
- [ ] MySQL reachable from Node (`DB_HOST`, `DB_PORT`, credentials)

## Environment (production `.env`)

| Variable | Production value |
|----------|------------------|
| `NODE_ENV` | `production` |
| `PORT` | `5002` |
| `HOST` | `0.0.0.0` |
| `APP_URL` | `https://www.theimis.com` |
| `FRONTEND_ORIGIN` | `https://www.theimis.com` |
| `DEBUG` | `false` |
| `LOG_LEVEL` | `error` |
| `JWT_SECRET` | Strong secret (32+ chars) |
| `DB_CONNECTION_LIMIT` | `10` |
| `RATE_LIMIT_API_MAX` | `200` |
| `REQUEST_RATE_WINDOW_MS` | `900000` (15 min) |
| `FORCE_HTTPS` | `true` |
| `IIMS_APPROVAL_GATE` | `true` |
| `PM2_INSTANCES` | `1` (single instance in ecosystem) |

Do **not** delete existing `.env` keys when merging — add missing keys only.

## PM2

```bash
npm install
mkdir -p logs
pm2 start ecosystem.config.js --env production
pm2 save
pm2 startup   # follow printed command once
```

Ecosystem settings:

- **Single fork** instance (`instances: 1`)
- **max_memory_restart:** `400M`
- **watch:** `false`
- Logs: `./logs/imis.out.log`, `./logs/imis.err.log`

## Reverse proxy (Nginx / Hostinger)

- [ ] Proxy `https://www.theimis.com` → `http://127.0.0.1:5002`
- [ ] TLS certificate active
- [ ] `X-Forwarded-Proto: https` passed to Node (`trust proxy` enabled in production)

## Post-deploy verification

- [ ] `pm2 status` — one `imis` process, memory under ~400 MB
- [ ] `curl -I https://www.theimis.com/api/health`
- [ ] Login as SSD (952252) — enterprise modules visible
- [ ] Login as institution user — **only granted modules** visible
- [ ] Teachers/TP/VL with no grants — **Teachers Dashboard** only
- [ ] Hard refresh browser (`Ctrl+F5`) after deploy
- [ ] Monitor CPU — polling intervals ≥ 60 s; live status panel 120 s

## CPU-saving measures (this release)

- Client polling minimum **60 s**; live system status **120 s**
- Tab hidden → polling paused (`imis-polling-guard.js`)
- `express-rate-limit` on `/api/` — 200 req / 15 min / IP
- In-memory **60 s** cache on `/api/dashboard/*`
- Static assets `maxAge` 7 days (HTML/CSS/JS remain `no-store`)
- PM2 single instance, 400 MB cap
- MySQL pool `connectionLimit: 10`

## Rollback

```bash
pm2 stop imis
git checkout <previous-tag-or-commit>
npm install
pm2 start ecosystem.config.js --env production
```

## Support

- Email: support@theimis.com
- Build stamp: check `/api/build-info` (SSD) or login footer
