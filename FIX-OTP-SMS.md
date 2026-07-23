# Fix OTP / SMS on VPS (www.theimis.com)

Use this when login OTP, forgot-password OTP, or Principal/HOI welcome SMS are not delivered.

**Related guides (uploaded with deploy):**

| File | Purpose |
|------|---------|
| [HOSTINGER-EMAIL-SETUP.md](./HOSTINGER-EMAIL-SETUP.md) | Create `noreply@theimis.com` (or similar) in Hostinger hPanel |
| [WHAT-TO-SHARE-FOR-OTP.md](./WHAT-TO-SHARE-FOR-OTP.md) | Safe checklist of values to fill in — **no passwords in chat** |
| [SETUP-OTP-ON-VPS.sh](./SETUP-OTP-ON-VPS.sh) | Read-only health check on the VPS (no secrets prompted) |

---

## 0. Quick checklist

1. Upload latest files: `.\UPLOAD-AND-DEPLOY.ps1 -UseNativeSsh` (includes this guide).
2. Create a **new** `@theimis.com` mailbox in Hostinger — see [HOSTINGER-EMAIL-SETUP.md](./HOSTINGER-EMAIL-SETUP.md).  
   **You do not need `developer@theimis.com`.** Use `noreply@theimis.com` (recommended) or `mail@theimis.com` / `support@theimis.com`.
3. Sign up at [africastalking.com](https://africastalking.com) for live SMS (Kenya).
4. SSH into the VPS, edit `/var/www/imis/.env` with your values — see [WHAT-TO-SHARE-FOR-OTP.md](./WHAT-TO-SHARE-FOR-OTP.md).
5. Restart the stack (section 4 below).
6. Confirm health (section 1 below).

---

## 1. Diagnose

SSH into the VPS:

```bash
cd /var/www/imis   # default deploy directory
```

### Option A — Docker nginx on port 80 (no host SSL)

```bash
curl -s http://127.0.0.1/api/health/messaging | jq .
# or without jq:
curl -s http://127.0.0.1/api/health/messaging
```

### Option B — Host SSL nginx → Docker on :8080 (after `ENABLE-HTTPS-NOW.sh`)

```bash
curl -s http://127.0.0.1:8080/api/health/messaging | jq .
```

### Option C — Public URL (from anywhere)

```bash
curl -s https://www.theimis.com/api/health/messaging | jq .
```

Or run the bundled checker (tries both local paths):

```bash
cd /var/www/imis && bash SETUP-OTP-ON-VPS.sh
```

### What to look for

| Field | Expected (production) |
|-------|----------------------|
| `sms_channel_ready` | `true` |
| `at_sms_configured` | `true` |
| `at_sms_sandbox` | `false` for live SMS |
| `smtp_configured` | `true` **or** SendGrid configured in `.env` for email OTP fallback |

If `sms_channel_ready` is `false` **and** neither SMTP nor SendGrid is configured, OTP cannot reach users.

Full monitor view (includes DB + recommendations):

```bash
curl -s http://127.0.0.1:8080/api/health/monitor | jq .checks.messaging
# adjust URL to :80 or https://www.theimis.com as above
```

---

## 2. Create email on Hostinger (not Zoho unless you already use it)

**`developer@theimis.com` is only an old example in `.env.example`.** If that mailbox does not exist in Hostinger, create a new one:

| Address | Best for |
|---------|----------|
| **`noreply@theimis.com`** | **Recommended** — OTP, password reset, transactional mail |
| `support@theimis.com` | Replies from users; security alert inbox |
| `mail@theimis.com` | General contact |

Step-by-step: [HOSTINGER-EMAIL-SETUP.md](./HOSTINGER-EMAIL-SETUP.md)

### Hostinger SMTP (use when mailbox is on Hostinger)

```env
SMTP_HOST=smtp.hostinger.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=YOUR_EMAIL@theimis.com
SMTP_PASS=your_hostinger_mailbox_password
SMTP_FROM=THE-IMIS <YOUR_EMAIL@theimis.com>
EMAIL_FROM_ADDRESS=YOUR_EMAIL@theimis.com
EMAIL_FROM_NAME=THE-IMIS
```

### Zoho SMTP (only if you host `@theimis.com` mail on Zoho, not Hostinger)

```env
SMTP_HOST=smtp.zoho.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=YOUR_EMAIL@theimis.com
SMTP_PASS=your_zoho_app_password
SMTP_FROM=THE-IMIS <YOUR_EMAIL@theimis.com>
```

**Do not mix:** if the mailbox lives on Hostinger, use `smtp.hostinger.com`. Zoho SMTP will fail for a Hostinger-only mailbox.

### SendGrid (optional alternative to SMTP)

SendGrid can replace SMTP entirely. In `.env`:

```env
SENDGRID_API_KEY=SG.xxxxxxxxxxxx
SENDGRID_FROM=noreply@theimis.com
SENDGRID_FROM_NAME=THE-IMIS
```

Domain must be authenticated in SendGrid. See `.env.example` comments.

---

## 3. Configure Africa's Talking (recommended for Kenya SMS)

1. Sign up at [africastalking.com](https://africastalking.com).
2. **Live:** Dashboard → **Settings → API Keys** → create key; note your **username** (not `sandbox`).
3. Apply for alphanumeric **Sender ID** (`IMIS`) — required for live SMS to any Kenyan number (approval ~1–3 days).
4. Edit production `.env` on the VPS:

```bash
nano /var/www/imis/.env
```

Add or update:

```env
OTP_CHANNEL=sms_email
IMIS_LOGIN_REQUIRE_OTP=true

# Africa's Talking — LIVE
AT_API_KEY=atsk_your_live_api_key_here
AT_USERNAME=your_at_account_username
AT_FROM=IMIS
AFRICASTALKING_SANDBOX=false

# Email fallback (Hostinger example — replace YOUR_EMAIL@theimis.com)
SMTP_HOST=smtp.hostinger.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=YOUR_EMAIL@theimis.com
SMTP_PASS=your_mailbox_password_here
SMTP_FROM=THE-IMIS <YOUR_EMAIL@theimis.com>
EMAIL_FROM_ADDRESS=YOUR_EMAIL@theimis.com
```

**Sandbox testing only** (SMS only to numbers registered in the AT sandbox dashboard):

```env
AT_API_KEY=your_sandbox_api_key
AT_USERNAME=sandbox
AFRICASTALKING_SANDBOX=true
```

---

## 4. Restart the stack

After editing `.env`:

```bash
cd /var/www/imis
docker compose -f docker-compose.prod.yml up -d --build app
# nginx picks up when app is healthy; force if needed:
docker compose -f docker-compose.prod.yml up -d nginx
```

Wait ~30–90 s, then re-run the health check from section 1.

---

## 5. Send a test SMS (Super System Developer login required)

From the dashboard or API:

```bash
curl -X POST https://www.theimis.com/api/test-sms \
  -H "Authorization: Bearer YOUR_JWT" \
  -H "Content-Type: application/json" \
  -d '{"phone":"+2547XXXXXXXX"}'
```

---

## 6. Verify OTP flows

| Flow | Endpoint | Channel |
|------|----------|---------|
| Login OTP | `POST /api/auth/login` | `sms_email` (email + SMS when both configured) |
| Forgot password | `POST /api/public/forgot-password` | `sms_email` |
| Institution portal mobile reset | `POST /api/otp/send` | `sms` (falls back to email if `context.email` provided) |
| Principal/HOI welcome | `POST /api/users` | `send_welcome_via`: SMS / EMAIL / BOTH |

---

## 7. Common failures

| Symptom | Cause | Fix |
|---------|-------|-----|
| Guide files missing on VPS | Old deploy tarball | Run `UPLOAD-AND-DEPLOY.ps1 -UseNativeSsh` (uploads CriticalFiles including this doc) |
| "OTP sent" but nothing arrives | Providers not configured or sandbox-only | Set live AT vars + SMTP; check `/api/health/messaging` |
| SMS works in sandbox only | `AT_USERNAME=sandbox` | Switch to live username + approved `AT_FROM` |
| Email OTP fails, SMS works | Wrong SMTP host (Zoho vs Hostinger) | Match SMTP host to where the mailbox was created |
| 502 on forgot password | App down or no provider | Fix 502 first (`FIX-502-NOW.sh`); then configure at least one provider |
| Welcome SMS not sent on HOI register | `AT_API_KEY` missing | Set AT vars; API returns explicit warning in `message` |

---

## 8. Security — what NOT to paste in chat

| Never paste in chat / tickets | Where it belongs |
|-------------------------------|------------------|
| `SMTP_PASS`, mailbox password | `/var/www/imis/.env` on VPS only |
| `AT_API_KEY`, SendGrid key | `/var/www/imis/.env` on VPS only |
| `JWT_SECRET`, `DB_PASS`, `MYSQL_ROOT_PASSWORD` | `/var/www/imis/.env` on VPS only |

**Safe to share (masked):** email address chosen, AT username, `AT_FROM` sender ID, whether sandbox/live, SMTP host name. Use [WHAT-TO-SHARE-FOR-OTP.md](./WHAT-TO-SHARE-FOR-OTP.md) as the template.

---

## 9. Local development (no SMS provider)

```env
NODE_ENV=development
OTP_CHANNEL=console
IMIS_CONSOLE_OTP_ON_FAILURE=1
```

Restart Node and watch the terminal for OTP codes when testing forgot-password or login OTP.

**Never** set `IMIS_CONSOLE_OTP_ON_FAILURE=1` in production.
