# Hosting Deployment Guide — www.theimis.com

**Build:** rev117-security-multitenant  
**Do not deploy until DNS and SSL are ready.**

## 1. Server prerequisites

- Ubuntu 22.04+ or similar Linux VPS
- Node.js 20 LTS
- MySQL 8.x
- Nginx
- PM2 (`npm i -g pm2`)
- Certbot (`certbot --nginx`)

## 2. DNS records

| Type | Host | Value |
|------|------|-------|
| A | `www` | Your server public IP |
| A | `@` | Your server public IP (optional apex) |

## 3. Database setup

```sql
CREATE DATABASE iims_school_system CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'imis_app'@'localhost' IDENTIFIED BY 'STRONG_PASSWORD';
GRANT ALL PRIVILEGES ON iims_school_system.* TO 'imis_app'@'localhost';
FLUSH PRIVILEGES;
```

Tables are created automatically on first `npm start` via `src/server.js` migrations.

## 4. Application deploy

```bash
git clone <repo> /var/www/imis
cd /var/www/imis
cp .env.production.example .env.production
# Edit .env.production — set JWT_SECRET, DB_*, FRONTEND_ORIGIN=https://www.theimis.com
npm ci --omit=dev
mkdir -p logs uploads backups
pm2 start ecosystem.config.js --env production
pm2 save
pm2 startup
```

## 5. Nginx + SSL

```bash
sudo cp deploy/nginx-themis.conf.sample /etc/nginx/sites-available/themis.com
sudo ln -s /etc/nginx/sites-available/themis.com /etc/nginx/sites-enabled/
sudo nginx -t
sudo certbot --nginx -d www.theimis.com -d themis.com
sudo systemctl reload nginx
```

## 6. Environment variables

Use `.env.production.example` as the template. Critical values:

- `FRONTEND_ORIGIN=https://www.theimis.com`
- `FORCE_HTTPS=true`
- `SUPER_SYSTEM_DEVELOPER_MAX_ACCOUNTS=5`

## 7. Post-deploy — Live System Configuration (no redeploy)

1. Log in as **Super System Developer**
2. Open **Governance → System Configuration → Live Configuration**
3. Set:
   - **Email:** SendGrid API key / SMTP host, from address
   - **SMS:** Africa's Talking API key, username, sender ID
   - **Branding:** site name, support email
   - **URLs:** `https://www.theimis.com`, admission portal URL
   - **Feature flags:** OTP required, CSRF, backups

DB values override `.env` on the next request.

## 8. Africa's Talking / SendGrid production

| Provider | Live config keys | .env fallback |
|----------|------------------|---------------|
| SendGrid | `email.sendgrid_api_key`, `email.sendgrid_from` | `SENDGRID_*` |
| SMTP | `email.smtp_*` | `SMTP_*` |
| Africa's Talking | `sms.at_api_key`, `sms.at_username`, `sms.at_from` | `AT_*` |
| Twilio | `sms.twilio_*` | `TWILIO_*` |

## 9. Verify

```bash
curl -s https://www.theimis.com/api/health
```

Dashboard: hard refresh (Ctrl+F5) → confirm `dash-bundle-rev117-security-multitenant`.

## 10. Restart after code updates

```bash
cd /var/www/imis
git pull
npm ci --omit=dev
npm run restart
pm2 restart imis
```
