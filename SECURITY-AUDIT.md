# Security Audit — IMIS Production (pre go-live)

**Date:** 2026-05-24  
**Scope:** Codebase + planned VPS configuration for www.theimis.com  
**Status:** Pre-deployment (VPS not yet configured)  

---

## GO-LIVE security verdict: **CONDITIONAL GO** (after deploy)

The application code includes strong security defaults. Production hardening depends on successful VPS deployment and secret management.

---

## Passed (code review)

| Control | Implementation |
|---------|----------------|
| JWT auth | `JWT_SECRET` generated on VPS (64 chars), not in repo |
| HTTPS enforcement | `FORCE_HTTPS=true` in production env |
| CSP | `ENABLE_CSP=true` |
| CSRF | `IIMS_CSRF_ENABLED=true` |
| Rate limiting | API 600/15min, login 40/15min, OTP 80/15min |
| OTP login | `IMIS_LOGIN_REQUIRE_OTP=true` |
| Login lockout | 3 attempts / 15 min lockout |
| Threat monitor | `THREAT_MONITOR_ENABLED=true` |
| Env file permissions | `chmod 600` on `.env` / `.env.production` |
| Secrets in git | `.env`, `.env.production` in `.gitignore` |
| Nginx TLS | TLS 1.2/1.3, HSTS, security headers |
| Nginx rate limits | 30 req/s API, 5 req/s login |
| UFW firewall | OpenSSH + Nginx Full only |
| DB isolation | Dedicated `imis_app` user, localhost only |
| Upload size limit | 12 MB via Nginx |

---

## Requires action on VPS (post-deploy)

| Item | Priority | Action |
|------|----------|--------|
| Save generated credentials | **Critical** | Record SSD username/password and DB_PASS from deploy log |
| SendGrid / SMTP | High | Add `SENDGRID_API_KEY` or SMTP creds to `.env.production` for email OTP |
| Africa's Talking / Twilio | High | Add SMS API keys for OTP delivery |
| Redis password | Medium | Consider `requirepass` in redis.conf for production |
| MySQL root password | Medium | Run `mysql_secure_installation` if not done |
| SSH keys | High | Add key-based auth; disable password login after key works |
| Fail2ban | Medium | Install for SSH + Nginx brute-force protection |
| Backup verification | High | Test `deploy/backup.sh` and off-site copy |
| SSL auto-renewal | High | Verify `certbot renew --dry-run` after first cert |

---

## Failed / not verified

| Item | Status |
|------|--------|
| Live HTTPS headers | ❌ Not tested (site down) |
| SSL certificate validity | ❌ Not issued |
| Penetration test | ❌ Not run |
| Secret rotation procedure | ⚠️ Document after first deploy |

---

## Secrets handling

- **Never commit:** `.env`, `.env.production`, VPS passwords
- **VPS only:** `/var/www/imis/.env` (600 permissions)
- **Deploy script:** Generates JWT_SECRET, DB_PASS, SSD credentials automatically
- **Agent access:** No SSH key on deploy machine — correct (no leaked credentials)

---

## Recommendations before public launch

1. Enable SSH key auth; remove password-only access
2. Configure real email/SMS providers (OTP will fail without them)
3. Run `curl -I https://www.theimis.com` and verify HSTS + CSP headers
4. Test login OTP flow end-to-end
5. Schedule daily DB + uploads backup to external storage

---

## Overall security rating

**B+ (pre-deploy)** — Strong application defaults; production score depends on VPS hardening and provider API keys.
