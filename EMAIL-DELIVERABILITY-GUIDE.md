# THE-IMIS Email Deliverability Guide

This guide helps ensure registration, password, OTP, and welcome emails from THE-IMIS land in the **Primary** inbox instead of **Spam**. Code changes in `src/services/otpService.js` implement best-practice headers; **DNS authentication on your domain is required** for reliable delivery.

## Environment variables

Set these in `.env` (see `.env.example`):

```env
EMAIL_FROM_NAME=THE-IMIS
EMAIL_FROM_ADDRESS=noreply@theimis.com
EMAIL_REPLY_TO=support@theimis.com
LIST_UNSUBSCRIBE_MAILTO=support@theimis.com

# SendGrid (preferred)
SENDGRID_API_KEY=SG.xxxxx
SENDGRID_FROM=noreply@theimis.com

# Or SMTP fallback (Zoho, etc.)
SMTP_HOST=smtp.zoho.com
SMTP_PORT=587
SMTP_USER=developer@theimis.com
SMTP_PASS=your-app-password
SMTP_FROM="THE-IMIS" <noreply@theimis.com>
```

## DNS records (Hostinger / themis.com)

Configure these in your DNS panel (Hostinger → Domains → themis.com → DNS):

### SPF

Authorizes SendGrid (or your SMTP provider) to send mail for `@theimis.com`:

```
Type: TXT
Host: @
Value: v=spf1 include:sendgrid.net ~all
```

If using Zoho Mail instead of SendGrid for outbound:

```
v=spf1 include:zoho.com include:sendgrid.net ~all
```

### DKIM

**SendGrid:** Settings → Sender Authentication → Authenticate Your Domain → follow Hostinger CNAME instructions (typically 3 CNAME records like `s1._domainkey`, `s2._domainkey`).

**Zoho:** Mail → Email Configuration → DKIM → add the provided TXT/CNAME records.

### DMARC

Start in monitoring mode, then tighten after confirming delivery:

```
Type: TXT
Host: _dmarc
Value: v=DMARC1; p=none; rua=mailto:admin@theimis.com; fo=1
```

After 2–4 weeks of clean reports, consider `p=quarantine` or `p=reject`.

## SendGrid domain authentication (step-by-step)

1. Create a SendGrid account and verify a single sender or full domain.
2. **Settings → Sender Authentication → Authenticate Your Domain** → enter `theimis.com`.
3. Copy the CNAME records SendGrid provides into Hostinger DNS.
4. Wait for DNS propagation (up to 48 hours; often under 1 hour).
5. Click **Verify** in SendGrid.
6. Create an API key with **Mail Send** permission; set `SENDGRID_API_KEY`.
7. Set `SENDGRID_FROM=noreply@theimis.com` (must match authenticated domain).

## What the application sends

| Email type | Subject line (example) |
|------------|------------------------|
| OTP / verification | `THE-IMIS: Your verification code` |
| Password reset | `THE-IMIS: Your temporary sign-in password` |
| Welcome / registration | `THE-IMIS: Welcome to your institution account` |
| Password confirmation | `THE-IMIS: Password update confirmation` |

Each message includes:

- **From:** `"THE-IMIS" <noreply@theimis.com>`
- **Reply-To:** `support@theimis.com`
- **Plain text + HTML** multipart body
- **Message-ID** with `@theimis.com` domain
- **List-Unsubscribe** header (transactional best practice)
- **Preheader** text in HTML (reduces spam-score from HTML-only bodies)

Avoid putting words like "OTP", "FREE", or "URGENT" in subjects — they trigger spam filters.

## Warm-up advice

New domains and IPs should ramp volume gradually:

1. Week 1: internal team + 10–20 institutions only.
2. Week 2: double volume if bounce rate stays under 2%.
3. Avoid bulk blasts; transactional mail (OTP, password) performs best.
4. Monitor SendGrid **Activity** and **Suppressions** dashboards daily.

## Testing

1. Send a test OTP from the login page to a Gmail account.
2. Run [mail-tester.com](https://www.mail-tester.com/) — aim for **9/10 or higher**.
3. Check Gmail **Show original** → verify SPF=pass, DKIM=pass, DMARC=pass.
4. Confirm the message appears under **Primary**, not Promotions or Spam.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| Spam folder | Missing DKIM/SPF | Complete DNS authentication |
| Bounces | Wrong `SENDGRID_FROM` | Match authenticated domain exactly |
| No email | Provider not configured | Set `SENDGRID_API_KEY` or `SMTP_*` |
| Gmail "via sendgrid.net" | Domain not authenticated | Complete SendGrid domain auth |

## Cannot fix without DNS

Application code improves headers and content, but **inbox placement depends on domain reputation and DNS**. Complete SPF, DKIM, and DMARC on `theimis.com` before production launch.
