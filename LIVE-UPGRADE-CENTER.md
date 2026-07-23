# Live Upgrade Center Guide — rev134

**Location:** Dashboard → Governance → System Configuration → **Upgrade Center** tab

**Full briefing:** **SYSTEM-UPGRADE-GUIDE.md**

## Capabilities

| Feature | Description |
|---------|-------------|
| Maintenance mode | Toggle via `maintenance_mode` in system_config |
| Feature flags | AI Copilot, SMS OTP |
| Module activate/deactivate | Checkbox grid synced to `module_enabled_*` keys |
| Rollback stub | Calls `/api/system/repair` with `reseed_templates` — full rollback uses `deploy/rollback.sh` |

## Prerequisites

- Super System Developer role
- `system-config` module access

## Safe upgrade workflow

1. **Backup:** `./deploy/backup.sh` on VPS
2. Enable **maintenance mode** (optional)
3. Deploy new code: `./deploy/hostinger-production-deploy.sh`
4. Verify `/api/health` and `/api/build-info` → `rev134-profile-hosting-100`
5. Run **Module Diagnostics** health check
6. Toggle feature flags as needed
7. Disable maintenance mode
8. Hard refresh clients: `?v=134`

## Post-deploy checks (rev134)

| Check | Expected |
|-------|----------|
| `/api/health` | `"status":"ok"`, redis check present |
| Profile password | OTP flow works for teacher + SSD |
| Dashboard | Summary loads < 2s |
| First login | Temp password → forced change modal |

## Full rollback

```bash
cd /var/www/imis
./deploy/rollback.sh
pm2 restart imis
```

Template-only rollback: Template Management UI → restore previous version.

## Cron jobs (production VPS)

```bash
# Health every 5 min
*/5 * * * * /var/www/imis/deploy/health-check-cron.sh >> /var/www/imis/logs/health-cron.log 2>&1

# Backup daily 02:00 UTC
0 2 * * * /var/www/imis/deploy/backup-cron.sh >> /var/www/imis/logs/backup-cron.log 2>&1
```

## JWT session rotation

Authenticated users can refresh tokens without re-login:

```http
POST /api/auth/rotate-token
Authorization: Bearer <current-token>
```

Old token is blacklisted via Redis.
