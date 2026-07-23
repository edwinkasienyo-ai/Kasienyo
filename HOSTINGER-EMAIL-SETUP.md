# Hostinger email setup for themis.com

Create a mailbox on Hostinger so IMIS can send OTP and password-reset email via SMTP.

**You do not need `developer@theimis.com`.** That name appears only as an old example in `.env.example`. Create any of these instead:

| Address | Recommended use |
|---------|-----------------|
| **`noreply@theimis.com`** | **Best for OTP / transactional mail** |
| `support@theimis.com` | User replies; security alerts |
| `mail@theimis.com` | General contact |

Pick **one** for SMTP (`SMTP_USER`). You can create additional addresses later.

---

## Prerequisites

- Domain `theimis.com` is on your Hostinger account.
- DNS for email is active (Hostinger usually configures this when you add Email Hosting).

---

## Step 1 — Open Email in hPanel

1. Log in to [Hostinger hPanel](https://hpanel.hostinger.com).
2. Select your **theimis.com** site / hosting plan.
3. Go to **Emails** (or **Email Accounts** under **Email**).

If you do not see Email:

- Add **Email Hosting** for `theimis.com`, or
- Confirm the domain uses Hostinger nameservers / MX records.

---

## Step 2 — Create the mailbox

1. Click **Create email account** (or **Add email account**).
2. **Email:** `noreply` (full address: `noreply@theimis.com`).
3. **Password:** strong password (16+ characters). **Save it in a password manager** — you will enter it once in `/var/www/imis/.env` as `SMTP_PASS`.
4. **Storage:** default is fine (1–10 GB).
5. Click **Create**.

Repeat only if you also want `support@theimis.com` or `mail@theimis.com`.

---

## Step 3 — Note SMTP settings (for `.env`)

Hostinger SMTP for custom-domain mailboxes:

| Setting | Value |
|---------|-------|
| Outgoing server | `smtp.hostinger.com` |
| Port | `587` |
| Encryption | STARTTLS (in `.env`: `SMTP_SECURE=false`) |
| Username | Full email, e.g. `noreply@theimis.com` |
| Password | The mailbox password from Step 2 |

**Do not use** `smtp.zoho.com` unless your `@theimis.com` mail is hosted on Zoho, not Hostinger.

---

## Step 4 — Test from Hostinger (optional)

1. In hPanel → **Emails** → open **Webmail** for `noreply@theimis.com`.
2. Log in with the mailbox password.
3. Send a test message to your personal Gmail/Outlook to confirm the mailbox works.

---

## Step 5 — Configure IMIS on the VPS

SSH to the VPS:

```bash
nano /var/www/imis/.env
```

Set (replace with your mailbox):

```env
SMTP_HOST=smtp.hostinger.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=noreply@theimis.com
SMTP_PASS=your_mailbox_password_here
SMTP_FROM=THE-IMIS <noreply@theimis.com>
EMAIL_FROM_ADDRESS=noreply@theimis.com
EMAIL_FROM_NAME=THE-IMIS
EMAIL_REPLY_TO=support@theimis.com
SECURITY_ALERT_EMAIL=support@theimis.com
```

Save (`Ctrl+O`, Enter, `Ctrl+X`).

Restart app:

```bash
cd /var/www/imis
docker compose -f docker-compose.prod.yml up -d --build app
```

Verify:

```bash
bash SETUP-OTP-ON-VPS.sh
# or
curl -s http://127.0.0.1:8080/api/health/messaging | jq .smtp_configured
```

Expect `"smtp_configured": true`.

---

## Step 6 — What to tell your developer (no secrets)

Share only:

- Mailbox: `noreply@theimis.com`
- SMTP host: `smtp.hostinger.com`
- Port: `587`
- “Password and API keys are set in `.env` on the VPS”

Use [WHAT-TO-SHARE-FOR-OTP.md](./WHAT-TO-SHARE-FOR-OTP.md) for the full checklist.

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Cannot find `developer@theimis.com` | It was never created — use `noreply@theimis.com` instead |
| Authentication failed | Wrong password; reset in hPanel → Emails → Manage → Change password |
| SMTP connection timeout | Confirm VPS outbound port 587 is not blocked; try from VPS: `curl -v telnet://smtp.hostinger.com:587` |
| Mail goes to spam | Add SPF/DKIM in hPanel → Emails → **DNS / Email records** (Hostinger wizard) |
| `smtp_configured: false` after edit | Ensure `SMTP_HOST`, `SMTP_USER`, and `SMTP_PASS` are all non-empty; recreate app container |

---

## Zoho vs Hostinger (quick decision)

| Your mail lives on… | Use SMTP host |
|---------------------|---------------|
| Hostinger Email | `smtp.hostinger.com` |
| Zoho Mail for `@theimis.com` | `smtp.zoho.com` + Zoho **app password** |

If you created the mailbox in Hostinger hPanel (this guide), use **Hostinger SMTP only**.
