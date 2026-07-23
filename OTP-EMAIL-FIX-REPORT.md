# OTP Email Fix Report (rev153)

## Why Gmail (`themisbasic@gmail.com`) was still used

1. **SendGrid took priority over SMTP** — `sendTransactionalEmail` tried SendGrid first whenever `SENDGRID_API_KEY` + `SENDGRID_FROM` were set, even when Hostinger `SMTP_*` was configured. A stale SendGrid sender or DB `email.sendgrid_from` could still show the old Gmail identity.
2. **From address resolved at module load** — `EMAIL_FROM_ADDRESS` was read once at startup, before `systemConfigService` runtime overlay and before `.env` hot reload.
3. **`SMTP_FROM` display format** — Values like `THE-IMIS <support@theimis.com>` were passed whole to SendGrid’s `from.email` field without parsing the mailbox.
4. **Gmail fallback in docs/examples** — `.env.local.example` still commented `themisbasic@gmail.com` (demoted in rev153).

## What changed

| Area | Change |
|------|--------|
| `src/services/otpService.js` | Parse `EMAIL_FROM_ADDRESS` / `SMTP_FROM` / `SMTP_USER`; **prefer SMTP when `SMTP_*` is set**; demote Gmail unless it is the configured `SMTP_USER`; dev-only `[email] dispatch via …; From=…` log (no secrets). |
| `src/app.js` | `/api/health/messaging` exposes `email_from_address`, `email_provider_preference`, `smtp_user_mailbox`. |
| `.env.example` | Primary From `support@theimis.com`, `EMAIL_PROVIDER=smtp`, sample Hostinger SMTP block. |
| `.env.local.example` | Hostinger example replaces Gmail default comments. |

## Production `.env` checklist

```env
SMTP_HOST=smtp.hostinger.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=support@theimis.com
SMTP_PASS=<mailbox-password>
SMTP_FROM=THE-IMIS <support@theimis.com>
EMAIL_FROM_ADDRESS=support@theimis.com
EMAIL_FROM_NAME=THE-IMIS
EMAIL_REPLY_TO=support@theimis.com
EMAIL_PROVIDER=smtp
OTP_CHANNEL=email
```

Optional: remove or blank `SENDGRID_API_KEY` / `SENDGRID_FROM` if you do not use SendGrid.

**System Configuration UI:** set `email.smtp_from` to `support@theimis.com` (not Gmail). DB values override `.env`.

## Verify after restart

```bash
curl -s http://localhost:5002/api/health/messaging
```

Expect: `email_from_address`: `support@theimis.com`, `email_provider_preference`: `smtp`, `smtp_user_mailbox`: `support@theimis.com`.

Dev OTP send: server log line `[email] dispatch via smtp; From="THE-IMIS" <support@theimis.com>`.
