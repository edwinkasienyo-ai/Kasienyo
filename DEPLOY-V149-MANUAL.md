# v149 tenant-hardening — manual VPS deploy (if SSH password prompt blocks automation)

Archive is built locally at: `%TEMP%\imis-deploy-production.tgz` (22 files, ~279 KB)

## Option A — Windows SCP + SSH (enter root password when prompted)

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
& ".\RUN-DEPLOY-V149-tenant-hardening.ps1"
```

## Option B — Hostinger Web Terminal (paste after uploading archive to /tmp/)

Upload `imis-deploy-production.tgz` to `/tmp/` via hPanel File Manager or WinSCP, then:

```bash
cd /var/www/imis
tar xzf /tmp/imis-deploy-production.tgz
sed -i 's/\r$//' scripts/vps-deploy-rev149.sh
bash scripts/vps-deploy-rev149.sh
```

## Post-deploy smoke tests (from your PC)

```powershell
curl.exe -sf http://46.202.135.220/api/health
curl.exe -sf http://46.202.135.220/api/build-info
```

On VPS (Section 5):

```bash
docker exec -w /app imis_app node scripts/verify-tenant-gate-registration.js
docker exec -w /app imis_app node scripts/test-login-tenant-integrity.js http://127.0.0.1:5002
```

Browser: **Ctrl+Shift+R**, then `sessionStorage.clear(); location.reload();`
