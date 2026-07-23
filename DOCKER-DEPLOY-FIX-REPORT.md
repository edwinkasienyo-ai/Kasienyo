# Docker Production Deploy Fix Report

**Date:** 2026-05-25 (updated)  
**VPS:** 46.202.135.220  
**Path:** `/var/www/imis`  
**User symptom:** compose run from `/root/` (file not found), containers crash-looping, `curl http://46.202.135.220/api/health` → **connection refused** on port 80.

---

## Root cause (final)

| # | Issue | Effect |
|---|--------|--------|
| 1 | **Wrong working directory** | `docker compose -f docker-compose.prod.yml` run from `/root/` → compose file not found; stack never started correctly. |
| 2 | **Nothing listening on :80** | Connection **refused** (not timeout) = host nginx stopped/disabled but Docker nginx not up, or stack crash-looping. |
| 3 | **App crash-loop** | Missing/invalid `.env` (`JWT_SECRET`), or `DB_HOST=127.0.0.1` in `.env` overriding Docker `db` service. |
| 4 | **MySQL 8.4 startup** | Removed deprecated `--default-authentication-plugin=caching_sha2_password` (can prevent `imis_db` from staying up). |
| 5 | **Healthcheck / nginx ordering** | App healthcheck used `wget` (not in image); nginx waited for `service_healthy` → port 80 never bound while app flapped. |
| 6 | **Host nginx + PM2 conflict** | `DEPLOY-RUN-NOW.sh` enables host nginx/PM2 on `:80`/`:5002`, fighting Docker. |
| 7 | **SSH automation** | Agent cannot SSH (`Permission denied (publickey,password)`); fixes delivered as scripts for Web Terminal. |

**Primary fix:** `cd /var/www/imis` → `bash VPS-FIX-NOW.sh` (HTTP-only Docker nginx on `:80`, `DB_HOST=db`, preserve volumes).

---

## Files changed (this pass)

| File | Change |
|------|--------|
| `docker-compose.prod.yml` | `DATABASE_HOST=db`, Node `fetch` healthcheck, longer `start_period`, removed bad MySQL flag, nginx `depends_on: service_started` |
| `Dockerfile` | `HOST=0.0.0.0`, `FORCE_HTTPS=false`, install `wget`/`curl`, Node healthcheck |
| `deploy/nginx-docker.conf` | Upstream `app:5002` (compose service DNS) |
| `src/config/db.js` | Honour `DATABASE_HOST` alias |
| `VPS-FIX-NOW.sh` | **New** — one-shot VPS repair |
| `VPS-DEPLOY-STEPS.md` | **New** — operator guide (main deliverable) |
| `.env.docker.example` | **New** — Docker `.env` template |
| `deploy/docker-fix-and-restart.sh` | Delegates to `VPS-FIX-NOW.sh` |

**Preserved volumes:** `imis_db_data`, `imis_redis_data`, `./uploads`, `./logs` (no `docker compose down -v`).

---

## Correct stack layout

```
Internet :80
  → [Hostinger hPanel firewall — TCP 80]
  → [UFW allow 80/tcp]
  → imis_nginx (80:80)  proxy_pass http://app:5002
  → imis_app (HOST=0.0.0.0:5002)
  → imis_db (db), imis_redis (redis)
```

| Item | Value |
|------|-------|
| Compose | `docker-compose.prod.yml` |
| App container | `imis_app` |
| Upstream | `http://app:5002` |
| DB host in app | `db` / `DATABASE_HOST=db` |
| Redis | `redis://redis:6379` |
| Public port | `80` only (HTTP) |

---

## Deploy procedure

### A. Upload (Windows)

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
.\UPLOAD-AND-DEPLOY.ps1 -UseNativeSsh
```

### B. Fix (VPS Web Terminal)

```bash
cd /var/www/imis
bash VPS-FIX-NOW.sh
```

See **`VPS-DEPLOY-STEPS.md`** for full numbered steps.

---

## Verification

```bash
cd /var/www/imis
docker compose -f docker-compose.prod.yml ps
curl -sf http://127.0.0.1/api/health
curl -sf http://46.202.135.220/api/health
docker logs imis_app --tail 50
docker logs imis_nginx --tail 30
```

**PC:**

```powershell
curl.exe http://46.202.135.220/api/health
```

---

## Remote SSH status

```
ssh root@46.202.135.220
→ Permission denied (publickey,password)
```

Use Hostinger **Web Terminal** or add your SSH public key in hPanel, then scp/`UPLOAD-AND-DEPLOY.ps1` works.

---

## Status

| Check | Expected after fix |
|-------|-------------------|
| Compose from `/var/www/imis` | OK |
| `imis_nginx` binds `0.0.0.0:80` | OK |
| Local `curl 127.0.0.1/api/health` | HTTP 200 JSON |
| External `curl 46.202.135.220/api/health` | HTTP 200 if hPanel firewall allows :80 |
| Volumes | Preserved (no `-v` on down) |

**Deliverable for operators:** `VPS-DEPLOY-STEPS.md`  
**One command fix on VPS:** `bash VPS-FIX-NOW.sh`
