# IMIS System Recovery Pack

**Build:** `rev632-dash-gov-security`  
**Updated:** 2026-08-11  
**Purpose:** If your PC SSD fails, use this folder + GitHub to restore IMIS completely.

---

## 1. Source of truth (Git)

| Item | Value |
|------|--------|
| Repository | `https://github.com/edwinkasienyo-ai/Kasienyo.git` |
| Branch | `feature/ocr-marksheet-upload` (or `main` after merge) |
| Local path | `C:\Users\PSC-0013\Desktop\BASIC EDUCATION` |

```powershell
git clone https://github.com/edwinkasienyo-ai/Kasienyo.git "BASIC EDUCATION"
cd "BASIC EDUCATION"
npm ci
```

---

## 2. Production VPS

| Item | Value |
|------|--------|
| Host | `46.202.135.220` |
| Domain | `https://www.theimis.com` |
| App path | `/var/www/imis` |
| SSH key | `%USERPROFILE%\.ssh\id_ed25519_imis` (or `id_rsa`) |
| Docker app container | `imis_app` |
| Docker DB | `imis_db` / MySQL |
| Docker Redis | `imis_redis` |
| Nginx | host SSL proxy → Docker `:8080` |

### Deploy from Windows (after clone)

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
powershell -ExecutionPolicy Bypass -File .\RUN-DEPLOY-V632-dash-gov-security.ps1
```

Or use copy in `system-recovery/scripts/RUN-DEPLOY-V632-dash-gov-security.ps1`.

---

## 3. Docker stack (copies in `docker/`)

| File | Role |
|------|------|
| `Dockerfile` | Node 20 Alpine app image |
| `docker-compose.prod.yml` | app + MySQL + Redis + nginx |
| `docker-compose.yml` | local dev stack |
| `.dockerignore` | build exclusions |

### VPS commands (SSH)

```bash
cd /var/www/imis
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs -f app --tail 50
bash scripts/sync-public-into-docker-on-vps.sh
```

---

## 4. Environment variables

**Never commit real secrets.** Templates are in `env-templates/`:

- `.env.example` — local dev
- `.env.docker.example` — Docker dev
- `.env.production.example` — production keys list

On VPS, live secrets live in `/var/www/imis/.env` only.

Required production keys: `MYSQL_ROOT_PASSWORD`, `IMIS_DB_PASS`, `JWT_SECRET`, `DB_*`, `REDIS_URL`, `IIMS_BUILD_STAMP`.

---

## 5. Nginx / SSL (`deploy/`)

| File | Role |
|------|------|
| `nginx-docker.conf` | nginx inside Docker |
| `nginx-host-ssl-proxy.conf` | host TLS → Docker 8080 |
| `nginx-snippet-imis-hot-reload.conf` | hot reload snippet |

---

## 6. rev632 changes (this release)

- Calendar save + “Saved successfully”
- Capitation & Vote Heads (Tuition / Operations / Infrastructure)
- Learners Master Register grade/stream filters + exports
- Dashboard export APIs (incl. teachers PDF)
- Institution assets + discipline fallbacks
- User registration: class teacher + module rights
- Login attempt logging + Threat Engine linkage

---

## 7. Cursor IDE

See `cursor/README.md` — workspace path, SSH, and agent skills location.

---

## 8. Emergency checklist

1. Clone GitHub repo to new machine
2. Copy `.env` from secure backup (password manager / VPS)
3. Run `RUN-DEPLOY-V632-dash-gov-security.ps1`
4. Hard refresh browser: `Ctrl+Shift+R`
5. Verify footer shows `rev632-dash-gov-security`
6. Test login + MoE dashboard institution picker

---

## 9. Local dev

```powershell
npm ci
# copy .env.example to .env and fill DB credentials
node src/server.js
# http://localhost:5080/dashboard.html
```
