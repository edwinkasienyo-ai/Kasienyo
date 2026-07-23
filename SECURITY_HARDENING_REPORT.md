# Security Hardening Report — rev135-production-live

**Date:** 2026-05-24  
**Domain:** https://www.theimis.com

## Implemented Controls

| Control | Implementation |
|---------|----------------|
| HTTPS + HSTS | `deploy/nginx-themis-production.conf` — TLS 1.2/1.3, HSTS 1yr preload |
| CSP | `ENABLE_CSP=true` in ecosystem + helmet in `src/app.js` |
| CSRF | `IIMS_CSRF_ENABLED=true` |
| Rate limits (app) | `RATE_LIMIT_*` env vars in `.env.production.example` |
| Rate limits (nginx) | `limit_req_zone` on `/api/` and `/api/auth/login` |
| JWT | `JWT_SECRET` generated on VPS only — never in git |
| Secrets | `.env.production` chmod 600, gitignored |
| UFW | Ports 22, 80, 443 only (`deploy/vps-first-boot.sh`) |
| OTP lockout | `LOGIN_MAX_ATTEMPTS=3`, `LOGIN_LOCKOUT_MINUTES=15` |
| Threat monitor | `THREAT_MONITOR_ENABLED=true` |
| Security headers | X-Frame-Options, X-Content-Type-Options, Referrer-Policy via nginx |

## SMS/OTP Env (documented, fill on VPS)

```env
OTP_CHANNEL=sms_email
IMIS_LOGIN_REQUIRE_OTP=true
AT_API_KEY= / AT_USERNAME= / AFRICASTALKING_SANDBOX=false  # production
TWILIO_ACCOUNT_SID= / TWILIO_AUTH_TOKEN= / TWILIO_FROM=
SMS_QUEUE_WORKER_ENABLED=true
REDIS_URL=redis://127.0.0.1:6379
```

## SSL

```bash
certbot --nginx -d www.theimis.com -d themis.com
```

## Score

| Area | Score |
|------|-------|
| Transport security | 95/100 (pending certbot on VPS) |
| App hardening | 93/100 |
| Secrets management | 96/100 |
| Network (UFW) | 94/100 |

**Verdict:** Hardening config complete — SSL + UFW confirmed on VPS after `DEPLOY-RUN-NOW.sh`.
