# IMIS on Hostinger VPS — Docker deploy (copy-paste guide)

**VPS IP:** `46.202.135.220`  
**Project path:** `/var/www/imis`  
**Never run** `docker compose` from `/root/` — the compose file lives under `/var/www/imis`.

---

## Run these 3 commands RIGHT NOW (Web Terminal)

If the project is already on the VPS:

```bash
cd /var/www/imis
ls -la docker-compose.prod.yml deploy/nginx-docker.conf VPS-FIX-NOW.sh
bash VPS-FIX-NOW.sh
```

If `VPS-FIX-NOW.sh` is missing, upload from Windows first (see **Step 0** below), then run the three commands again.

---

## Step 0 — Upload from Windows (if VPS folder is empty or old)

On your **Windows PC** (PowerShell):

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
.\UPLOAD-AND-DEPLOY.ps1 -UseNativeSsh
```

That uploads a tarball and extracts it to `/var/www/imis`.  
Then continue on the VPS from **Step 1**.

**Manual upload alternative** (if you have the zip/tar on disk):

```bash
mkdir -p /var/www/imis
cd /var/www/imis
# if archive is in /tmp:
tar -xzf /tmp/imis-rev135-deploy.tar.gz -C /var/www/imis --strip-components=0
# OR unzip:
# unzip -o /tmp/imis-rev134-deploy.zip -d /var/www/imis
```

**Git clone alternative** (if repo is on GitHub):

```bash
mkdir -p /var/www
cd /var/www
git clone YOUR_REPO_URL imis
cd imis
```

---

## Step 1 — Go to the project directory

```bash
cd /var/www/imis
```

If you see `No such file or directory`, complete **Step 0** first.

---

## Step 2 — Confirm required files exist

```bash
ls -la docker-compose.prod.yml deploy/nginx-docker.conf VPS-FIX-NOW.sh
ls -la sql/schema.sql package.json Dockerfile
```

You should see all of the above. If `docker-compose.prod.yml` is missing, the upload did not finish.

---

## Step 3 — Create `.env` (only if missing)

Check:

```bash
test -f .env && echo ".env exists" || echo ".env MISSING"
```

If missing, copy the Docker template:

```bash
cp .env.docker.example .env
chmod 600 .env
```

Edit secrets (or let `VPS-FIX-NOW.sh` generate them):

```bash
nano .env
```

**Minimum values** (placeholders — script can auto-generate):

| Variable | Value for Docker |
|----------|------------------|
| `JWT_SECRET` | 64+ random characters |
| `DB_HOST` | `db` |
| `DATABASE_HOST` | `db` |
| `DB_USER` | `imis_app` |
| `DB_PASS` | same as `IMIS_DB_PASS` |
| `DB_NAME` | `iims_school_system` |
| `IMIS_DB_PASS` | MySQL app password |
| `MYSQL_ROOT_PASSWORD` | MySQL root password |
| `REDIS_URL` | `redis://redis:6379` |
| `FORCE_HTTPS` | `false` |
| `HOST` | `0.0.0.0` |
| `PORT` | `5002` |

Generate a JWT secret:

```bash
openssl rand -base64 48 | tr -d '\n/+=' | head -c 64
echo
```

---

## Step 4 — Run the one-shot fix script

```bash
cd /var/www/imis
chmod +x VPS-FIX-NOW.sh
bash VPS-FIX-NOW.sh
```

What it does:

1. Stops **host** nginx (frees port 80)
2. Opens UFW port 80
3. `docker compose -f docker-compose.prod.yml down` (**no** `-v` — keeps database volumes)
4. `docker compose -f docker-compose.prod.yml up -d --build`
5. Shows logs and runs health curls

**Do not run** from `/root/`:

```bash
# WRONG — file not found:
cd /root
docker compose -f docker-compose.prod.yml up -d
```

---

## Step 5 — Verify (on VPS)

```bash
docker compose -f docker-compose.prod.yml ps
curl -sf http://127.0.0.1/api/health
curl -sf http://46.202.135.220/api/health
```

Expected containers:

| Name | Role |
|------|------|
| `imis_app` | Node app on `0.0.0.0:5002` inside Docker |
| `imis_nginx` | `0.0.0.0:80->80/tcp` |
| `imis_db` | MySQL 8.4 |
| `imis_redis` | Redis 7 |

**From your PC:**

```powershell
curl.exe -v --connect-timeout 15 http://46.202.135.220/api/health
```

Browser:

- http://46.202.135.220/
- http://46.202.135.220/api/health

---

## Step 6 — If something still fails

### Containers restarting

```bash
docker logs imis_app --tail 100
docker logs imis_db --tail 50
docker logs imis_nginx --tail 30
```

| Log message | Fix |
|-------------|-----|
| `JWT_SECRET is missing` | Add `JWT_SECRET` to `.env`, rerun `bash VPS-FIX-NOW.sh` |
| `ECONNREFUSED` / `DB_HOST` | `.env` must use `DB_HOST=db`, not `127.0.0.1` |
| MySQL exits immediately | Check `docker logs imis_db`; ensure `MYSQL_ROOT_PASSWORD` / `IMIS_DB_PASS` set |
| nginx `host not found` | Wait for app container; rerun fix script |

### Connection refused on port 80

```bash
ss -tlnp | grep ':80'
docker ps
```

Only **one** process should listen on `:80` — prefer `imis_nginx`. Stop host nginx:

```bash
systemctl stop nginx
systemctl disable nginx
bash VPS-FIX-NOW.sh
```

### External timeout (but localhost works)

Open **Hostinger hPanel** → **VPS** → **Firewall** → allow inbound **TCP 80** from anywhere.

Also on VPS:

```bash
ufw allow 80/tcp
ufw status
```

---

## Step 7 — Architecture (reference)

```
Internet :80
  → imis_nginx (Docker, ports 80:80)
  → app:5002 (container imis_app, HOST=0.0.0.0)
  → db (MySQL), redis
```

Compose file: `docker-compose.prod.yml`  
Nginx config: `deploy/nginx-docker.conf`

---

## Quick command cheat sheet

```bash
cd /var/www/imis
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs app --tail 50
docker compose -f docker-compose.prod.yml restart app
bash VPS-FIX-NOW.sh
```

---

## Related files

| File | Purpose |
|------|---------|
| `VPS-FIX-NOW.sh` | One-shot repair on VPS |
| `VPS-DEPLOY-STEPS.md` | This guide |
| `.env.docker.example` | Docker `.env` template |
| `DOCKER-DEPLOY-FIX-REPORT.md` | Root-cause technical report |
| `UPLOAD-AND-DEPLOY.ps1` | Upload from Windows |
