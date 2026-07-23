# Hostinger Titan email for IMIS OTP (`support@theimis.com`)

Use this guide after you create **`support@theimis.com`** on Hostinger Titan mail for **theimis.com**.

You already configured DNS (MX, SPF, DKIM, DMARC) and webmail works — good. This document covers SMTP for IMIS login OTP and what to share with your developer **without** exposing your mailbox password.

---

## 1. Confirm DNS propagation (you likely did this already)

In **Hostinger hPanel → Emails → Manage → DNS records** (or **Connect Domain**), confirm green checks for:

| Record | Purpose |
|--------|---------|
| MX | Mail delivery to Hostinger |
| SPF | Authorizes Hostinger to send for `theimis.com` |
| DKIM | Signing for inbox placement |
| DMARC | Policy for spoofing / reporting |

Propagation can take up to **24–48 hours** globally. If webmail at `support@theimis.com` sends and receives, DNS is usually fine for SMTP too.

**Optional check:** send a test from Hostinger webmail to Gmail/Outlook and confirm it lands in Inbox (not Spam).

---

## 2. Get SMTP settings in Hostinger

1. Log in to [Hostinger hPanel](https://hpanel.hostinger.com).
2. Open **Emails** for **theimis.com**.
3. Select mailbox **`support@theimis.com`**.
4. Open **Connect apps & devices** (or **Configure email client** / **Manual setup**).

Typical **Hostinger Titan** outgoing settings:

| Setting | Value |
|---------|--------|
| SMTP host | `smtp.titan.email` |
| Port | `587` |
| Encryption | STARTTLS (`SMTP_SECURE=false` in IMIS) |
| Username | Full address: `support@theimis.com` |
| Password | The mailbox password you set in hPanel |

> Some Hostinger plans also show `smtp.hostinger.com`. Use the values shown on **your** mailbox’s **Connect apps & devices** page — Titan mailboxes usually use **`smtp.titan.email`**.

---

## 3. What to put in project `.env` (server only)

Copy from `.env.example` / `.env.production.example`. IMIS reads these via `src/services/otpService.js` (and related mail helpers).

**Never commit `.env` or paste real passwords in chat, WhatsApp, or markdown in git.**

```env
OTP_CHANNEL=email
# or OTP_CHANNEL=sms_email if SMS is also configured

SMTP_HOST=smtp.titan.email
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=support@theimis.com
SMTP_PASS=your_mailbox_password_here
SMTP_FROM=THE-IMIS <support@theimis.com>
EMAIL_FROM_ADDRESS=support@theimis.com
EMAIL_FROM_NAME=THE-IMIS
EMAIL_REPLY_TO=support@theimis.com
```

On the VPS:

```bash
nano /var/www/imis/.env
# paste values, save, then restart the app container/process
```

---

## 4. Environment variable template (for your records)

| Variable | Example value | Where to get it |
|----------|---------------|-----------------|
| `SMTP_HOST` | `smtp.titan.email` | Hostinger → Email → **Connect apps & devices** |
| `SMTP_PORT` | `587` | Same page |
| `SMTP_SECURE` | `false` | STARTTLS on port 587 |
| `SMTP_USER` | `support@theimis.com` | Your mailbox address |
| `SMTP_PASS` | *(mailbox password)* | hPanel mailbox password — **you keep this secret** |
| `SMTP_FROM` | `THE-IMIS <support@theimis.com>` | Display name + address |
| `EMAIL_FROM_ADDRESS` | `support@theimis.com` | Same mailbox |
| `OTP_CHANNEL` | `email` or `sms_email` | `email` = OTP by mail only; `sms_email` = try SMS + email |

Optional (already in `.env.example`):

| Variable | Example |
|----------|---------|
| `EMAIL_FROM_NAME` | `THE-IMIS` |
| `EMAIL_REPLY_TO` | `support@theimis.com` |
| `IMIS_LOGIN_REQUIRE_OTP` | `true` |

---

## 5. Verification after restart

### A. Messaging health

```bash
curl -s http://127.0.0.1:8080/api/health/messaging
```

Expect `"smtp_configured": true` when `SMTP_HOST`, `SMTP_USER`, and `SMTP_PASS` are all set.

### B. Login OTP flow

1. Open IMIS login page.
2. Enter username → **Generate OTP**.
3. Check **`support@theimis.com`** inbox (and spam folder once).
4. Enter OTP and complete login.

### C. Super System Developer (optional)

Dashboard → Live Configuration → messaging health, or `GET /api/otp/audit` after login as SSD.

---

## 6. Security — what to share with your developer

**Safe to share (no secrets):**

- Mailbox: `support@theimis.com`
- SMTP host: `smtp.titan.email`
- SMTP port: `587`
- Encryption: STARTTLS (`SMTP_SECURE=false`)
- OTP channel: `email` or `sms_email`
- “Mailbox password is already set in server `.env` — do not ask me to send it.”

**Never share:**

- `SMTP_PASS` / mailbox password in WhatsApp, email threads, tickets, or git
- Screenshots that show the password field

Developer adds `SMTP_PASS` directly on the server `.env` only.

---

## 7. Troubleshooting

| Problem | What to try |
|---------|-------------|
| `smtp_configured: false` | Ensure `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` are non-empty; restart app |
| Authentication failed | Reset mailbox password in hPanel → Emails → Manage |
| Connection timeout | Confirm VPS allows outbound **587**; test `telnet smtp.titan.email 587` |
| OTP not in inbox | Check spam; confirm SPF/DKIM/DMARC still green; verify `OTP_CHANNEL=email` |
| OTP only in server console | `OTP_CHANNEL=console` — change to `email` for production |

See also: [HOSTINGER-EMAIL-SETUP.md](./HOSTINGER-EMAIL-SETUP.md), [OTP-TESTING-GUIDE.md](./OTP-TESTING-GUIDE.md), [WHAT-TO-SHARE-FOR-OTP.md](./WHAT-TO-SHARE-FOR-OTP.md).

---

## Quick checklist — what you share vs what you keep

| Item | Share with dev? |
|------|-----------------|
| `support@theimis.com` | Yes |
| `smtp.titan.email` | Yes |
| Port `587` | Yes |
| STARTTLS / `SMTP_SECURE=false` | Yes |
| Mailbox password | **No — server `.env` only** |
