# Security Hardening — VPS (rev121)

## Application

| Control | Implementation |
|---------|----------------|
| HTTPS | `FORCE_HTTPS=true` + Nginx SSL |
| CSP | Nonce-based Helmet (`ENABLE_CSP=true`) |
| JWT | `JWT_SECRET` ≥16 chars required in production |
| JWT logout/revoke | `tokenBlacklistService` → Redis `jwt:blacklist:{hash}` with in-memory fallback |
| API rate limits | `createRateLimiter` on `/api/*` (600/15min default); login/OTP separate buckets |
| Nginx rate limits | `deploy/nginx-themis-production.conf` — 30r/s API, 5r/s login |
| OTP | Hashed storage, expiry, attempt limits (`otp_verifications`) |
| Uploads | Multer size limits; template MIME validation |
| RBAC | Super System Developer only for `/api/templates` |

## Redis (optional but recommended)

```env
REDIS_URL=redis://127.0.0.1:6379
```

Enables: distributed rate limits, JWT blacklist, SMS queue, template preview cache.

## Session store (optional)

For multi-instance PM2 cluster with shared sessions:

```env
SESSION_STORE=redis
# connect-redis + express-session — wire when adding cookie sessions
```

Currently JWT in `Authorization` header; blacklist covers logout.

## VPS checklist

- [ ] UFW: 22, 80, 443 only
- [ ] MySQL bind 127.0.0.1
- [ ] Redis bind 127.0.0.1 + requirepass
- [ ] `.env` mode 600, not in git
- [ ] Certbot auto-renew
- [ ] PM2 `max_memory_restart: 1500M`
- [ ] `scripts/pm2-health-watch.sh` in cron

## Threat monitor

`THREAT_MONITOR_ENABLED=true` — background scan every 5 minutes (rev119+).
