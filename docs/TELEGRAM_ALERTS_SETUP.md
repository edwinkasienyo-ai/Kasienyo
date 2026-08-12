# Telegram Security Alerts — Setup Guide

THE-IMIS sends SSD/security alerts via Telegram when `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` are set (see `src/services/opsAlertService.js`).

## What Telegram alerts cover

- Threat Monitor alerts (brute-force, mass delete, export spikes)
- Emergency security control changes (lockdown, read-only, freeze)
- Illegal content reports (`reason=illegal_content`)
- Ops alerts via `sendOpsAlert()` (batch failures, institution incidents)

## I cannot create a Telegram account for you

Telegram requires **your phone number** and SMS verification — only you can complete signup at [https://telegram.org](https://telegram.org) or the mobile app.

## IMPORTANT: Telegram commands are NOT VPS shell commands

If you paste BotFather text like `/newbot`, `/setdescription`, or `/token` into your **Hostinger SSH terminal**, Linux will try to run them as shell commands and fail with errors like:

```
-bash: /setdescription: No such file or directory
Command 'Bot' not found
```

**Those commands only work inside the Telegram app** — open Telegram on your phone or desktop, search **@BotFather**, and send commands there as chat messages.

Your VPS terminal (`root@srv1651240`) is for Linux commands only (edit `.env`, restart PM2, check DNS, etc.).

## Steps (≈5 minutes)

### 1. Create your Telegram account
Install Telegram on your phone and register with your number.

### 2. Create a bot (BotFather)
1. In Telegram, search **@BotFather**
2. Send `/newbot`
3. Choose a name and username (e.g. `TheImisSecurityBot`)
4. Copy the **HTTP API token** BotFather returns

### 3. Get your chat ID
1. Send any message to your new bot
2. Open in browser (replace `YOUR_TOKEN`):
   ```
   https://api.telegram.org/botYOUR_TOKEN/getUpdates
   ```
3. Find `"chat":{"id":123456789}` — that is your `TELEGRAM_CHAT_ID`

For a group channel, add the bot to the group, send a message, and use the group chat id (often negative).

### 4. Set production `.env`
```env
TELEGRAM_BOT_TOKEN=123456789:ABCdef...
TELEGRAM_CHAT_ID=123456789
```

### 5. Test locally
```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
node -e "require('dotenv').config(); require('./src/services/opsAlertService').sendTelegramMessage('IMIS Telegram test OK').then(console.log);"
```

Restart the app after setting env vars.

## VPS JWT secret (Step 6a)

On the VPS:
```bash
openssl rand -base64 48
```
Set as `JWT_SECRET=` in production `.env`, restart app. All sessions will require re-login (expected, not data loss).

## Backup encryption (Step 3)

```bash
openssl rand -base64 40
```
```env
BACKUP_ENCRYPTION_ENABLED=true
BACKUP_ENCRYPTION_KEY=[paste generated value]
```
Store a copy of the key **offline** (password manager), not only on the VPS.
