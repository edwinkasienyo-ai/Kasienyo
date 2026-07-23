# IMIS — Ultra Simple Deploy (Docker ONLY)

Use this guide on your **Hostinger VPS Web Terminal**. Five steps. No PowerShell here.

---

## Step 1 — Upload code from Windows

On your **Windows PC** (PowerShell), upload the project. Then stop — do not paste Windows commands into the Linux terminal.

---

## Step 2 — Reboot the VPS (clears zombie processes)

In **Web Terminal**, paste **one line at a time**:

```bash
reboot
```

Wait ~1 minute. Reconnect to Web Terminal.

> Skip reboot if you want — the fix script stops conflicting services for you.

---

## Step 3 — Go to the app folder (NOT /root)

```bash
cd /var/www/imis
```

**Wrong:** running `docker compose` from `/root` → "file not found".  
**Right:** always `cd /var/www/imis` first.

---

## Step 4 — Run the one-shot fix

```bash
bash VPS-FIX-NOW.sh
```

This script:

- Stops **host** nginx and PM2 (they fight Docker for port 80)
- Creates `.env` for Docker (HTTP, no HTTPS redirect loop)
- Starts **Docker only**: app + MySQL + Redis + nginx on port 80

**Do NOT run** `DEPLOY-RUN-NOW.sh` — that installs host nginx + PM2 and causes the two-stack conflict.

---

## Step 5 — Open the site

When the script prints **SUCCESS**:

**http://46.202.135.220/**

Health check: **http://46.202.135.220/api/health**

---

## Common mistakes (from screenshots)

| Mistake | Fix |
|--------|-----|
| Commands from `/root` | `cd /var/www/imis` first |
| `$env:USERPROFILE`, `type`, `Get-Content` in Web Terminal | Those are **Windows only** — use bash on VPS |
| Bracketed paste `[200~nano` errors | Paste **one line at a time**, or type manually |
| Ran `DEPLOY-RUN-NOW.sh` + Docker | Pick **Docker only** — use `VPS-FIX-NOW.sh` |
| Health redirects to `https://127.0.0.1:5002` | Old `.env` had `FORCE_HTTPS=true` — fix script sets `false` |

---

## Quick copy block

See **COPY-PASTE-NOW.txt** for the exact lines to paste.
