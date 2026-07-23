# What to share for OTP / SMS setup

Use this checklist when someone else will configure the VPS. **Do not paste passwords, API keys, or JWT secrets in chat, email, or tickets.**

## How to deliver secrets safely

| Method | When to use |
|--------|-------------|
| **Edit `.env` on the VPS yourself** | Best — SSH in, `nano /var/www/imis/.env`, save, restart Docker |
| **Password manager / encrypted share** | One-time link (1Password, Bitwarden Send, etc.) if someone else must type secrets |
| **Phone call** | Read mailbox password once; never store in chat logs |

---

## Step 1 — Create email first

Follow [HOSTINGER-EMAIL-SETUP.md](./HOSTINGER-EMAIL-SETUP.md).

**Recommended mailbox:** `noreply@theimis.com`

---

## Step 2 — Fill in this template (safe to share)

Copy the block below, replace placeholders, and send **without** secret values filled in. Put secrets only in `.env` on the VPS.

```
=== THE-IMIS OTP setup template ===

EMAIL (Hostinger)
  Mailbox created:        noreply@theimis.com   ← or mail@ / support@
  SMTP host:              smtp.hostinger.com
  SMTP port:              587
  SMTP secure (TLS):      false
  SMTP user:              noreply@theimis.com
  SMTP from display:      THE-IMIS <noreply@theimis.com>
  SMTP password:          [SET ON VPS ONLY — do not paste here]

SMS (Africa's Talking)
  Account username:       _____________________     (NOT "sandbox" for live)
  Sender ID (AT_FROM):    IMIS
  Sandbox or live:        live
  API key:                [SET ON VPS ONLY — do not paste here]

OTP behaviour
  OTP_CHANNEL:            sms_email
  IMIS_LOGIN_REQUIRE_OTP: true

Optional — security alerts (same or different inbox)
  SECURITY_ALERT_EMAIL:   support@theimis.com

Optional — SendGrid instead of SMTP
  Using SendGrid:         yes / no
  SENDGRID_FROM:          noreply@theimis.com
  SENDGRID_API_KEY:       [SET ON VPS ONLY]
```

---

## Step 3 — Map values to `/var/www/imis/.env`

| Template field | `.env` variable |
|----------------|-----------------|
| SMTP host | `SMTP_HOST` |
| SMTP port | `SMTP_PORT` |
| SMTP secure | `SMTP_SECURE` |
| SMTP user | `SMTP_USER` |
| SMTP password | `SMTP_PASS` |
| From display | `SMTP_FROM` |
| From address | `EMAIL_FROM_ADDRESS` |
| Display name | `EMAIL_FROM_NAME` |
| AT username | `AT_USERNAME` |
| AT API key | `AT_API_KEY` |
| Sender ID | `AT_FROM` |
| Live (not sandbox) | `AFRICASTALKING_SANDBOX=false` |
| OTP channel | `OTP_CHANNEL=sms_email` |
| Require login OTP | `IMIS_LOGIN_REQUIRE_OTP=true` |
| Alert inbox | `SECURITY_ALERT_EMAIL` |
| SendGrid key | `SENDGRID_API_KEY` |
| SendGrid from | `SENDGRID_FROM` |

Example `.env` snippet (secrets shown as placeholders — replace on VPS):

```env
OTP_CHANNEL=sms_email
IMIS_LOGIN_REQUIRE_OTP=true

SMTP_HOST=smtp.hostinger.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=noreply@theimis.com
SMTP_PASS=***PASTE_MAILBOX_PASSWORD_ON_VPS_ONLY***
SMTP_FROM=THE-IMIS <noreply@theimis.com>
EMAIL_FROM_ADDRESS=noreply@theimis.com
EMAIL_FROM_NAME=THE-IMIS

AT_API_KEY=***PASTE_AT_KEY_ON_VPS_ONLY***
AT_USERNAME=your_at_username
AT_FROM=IMIS
AFRICASTALKING_SANDBOX=false

SECURITY_ALERT_EMAIL=support@theimis.com
```

---

## Step 4 — Restart and verify

On the VPS:

```bash
cd /var/www/imis
docker compose -f docker-compose.prod.yml up -d --build app
bash SETUP-OTP-ON-VPS.sh
```

Expected: `sms_channel_ready: true` and `smtp_configured: true` (or SendGrid configured).

Public check: `https://www.theimis.com/api/health/messaging`

---

## What you CAN share (examples)

| OK to share | Example |
|-------------|---------|
| Email address | `noreply@theimis.com` |
| SMTP host | `smtp.hostinger.com` |
| AT username | `mycompany` |
| Sender ID | `IMIS` |
| Mode | live / sandbox |
| “Password set on VPS” | yes |

## What you must NOT share

| Never share | `.env` key |
|-------------|------------|
| Mailbox password | `SMTP_PASS` |
| Africa's Talking API key | `AT_API_KEY` |
| SendGrid API key | `SENDGRID_API_KEY` |
| JWT / DB passwords | `JWT_SECRET`, `DB_PASS`, `MYSQL_ROOT_PASSWORD` |

---

## Minimum 6 values for a working production OTP stack

1. **Email address** — e.g. `noreply@theimis.com`
2. **SMTP host** — `smtp.hostinger.com`
3. **SMTP user** — same as mailbox address
4. **SMTP password** — set on VPS only
5. **AT username** — live Africa's Talking username
6. **AT API key** — set on VPS only  
7. **AT_FROM** — `IMIS` (after Sender ID approval)  
8. **OTP_CHANNEL** — `sms_email`

Items 4 and 6 are secrets — confirm “configured on VPS” instead of pasting them.
