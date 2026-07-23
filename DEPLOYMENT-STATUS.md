# IMIS Deployment Status — rev135-production-live

**Date:** 2026-05-24  
**VPS:** 46.202.135.220 (`srv1651240.hstgr.cloud`)  
**App path:** `/var/www/imis`  
**Domain:** https://www.theimis.com  

---

## GO-LIVE Verdict: **NOT LIVE — SSH credentials required**

Automated deployment from the agent environment **could not complete** because SSH authentication failed (`Permission denied (publickey,password)`). No SSH private key is configured on this machine (`~/.ssh/` contains only `known_hosts`).

---

## Infrastructure checks (2026-05-24)

| Check | Result |
|-------|--------|
| DNS `www.theimis.com` → A record | ✅ `46.202.135.220` |
| SSH port 22 | ✅ Reachable |
| SSH auth (root/ubuntu, BatchMode) | ❌ Permission denied |
| HTTP port 80 | ❌ Connection refused / timeout |
| HTTPS port 443 | ❌ Connection timeout |
| App port 5002 | ❌ Not listening |
| `https://www.theimis.com/api/health` | ❌ Timeout (not deployed) |
| `https://www.theimis.com/api/build-info` | ❌ Timeout |
| PM2 `imis` online | ❌ Not verified (no SSH) |
| SSL certificate | ❌ Not issued (certbot not run) |

---

## What was prepared locally

| Item | Status |
|------|--------|
| `npm run check` | ✅ Passes |
| `DEPLOY-RUN-NOW.sh` | ✅ Updated with fresh-VPS bootstrap (apt install Node 20, Nginx, MySQL, Redis, Certbot) |
| `UPLOAD-AND-DEPLOY.ps1` | ✅ One-command upload + deploy script |
| Deployment archive (tar) | ✅ ~122 MB (excludes node_modules, .git, .env, backups) |
| Build stamp | `rev135-production-live` |

---

## Run deployment NOW (one command)

From PowerShell in the project root:

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
.\UPLOAD-AND-DEPLOY.ps1
```

Enter your **Hostinger root password** when prompted (hPanel → VPS → SSH access).

Non-interactive (password in env var for this session only — do not commit):

```powershell
$env:IMIS_SSH_PASSWORD = 'YOUR_ROOT_PASSWORD'
.\UPLOAD-AND-DEPLOY.ps1 -NonInteractive
```

---

## Manual fallback (if you already have an SSH session on the VPS)

**On Windows (upload):**

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
scp -r deploy public src sql scripts templates uploads package.json package-lock.json ecosystem.config.js DEPLOY-RUN-NOW.sh .env.production.example root@46.202.135.220:/var/www/imis/
```

**On VPS (deploy):**

```bash
cd /var/www/imis
chmod +x DEPLOY-RUN-NOW.sh deploy/*.sh
bash DEPLOY-RUN-NOW.sh 2>&1 | tee logs/deploy.log
```

---

## Post-deploy verification checklist

After deploy completes, confirm:

- [ ] `curl -sf https://www.theimis.com/api/health` → JSON with `"ok": true`
- [ ] `curl -sf https://www.theimis.com/api/build-info` → `"build_stamp":"rev135-production-live"`
- [ ] `https://www.theimis.com/dashboard.html` → 200
- [ ] `https://www.theimis.com/` → login page
- [ ] `pm2 list` → `imis` online (2 cluster instances)
- [ ] `certbot certificates` → valid SSL for www.theimis.com

---

## SSH error (agent)

```
root@46.202.135.220: Permission denied (publickey,password).
ubuntu@46.202.135.220: Permission denied (publickey,password).
```

**Fix:** Add your SSH public key in Hostinger hPanel → VPS → SSH keys, or run `UPLOAD-AND-DEPLOY.ps1` with root password.
