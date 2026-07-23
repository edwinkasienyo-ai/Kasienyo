# Deploy Status — rev135-production-live

**Date:** 2026-05-24  
**Target:** https://www.theimis.com  
**VPS:** 46.202.135.220

## Status: ⏳ PENDING VPS EXECUTION

Agent cannot SSH/SCP (no key). User SSH session required.

## Run Now (on VPS)

```bash
# If code not yet on server — from Windows PowerShell:
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
scp -r deploy public src sql scripts package.json package-lock.json ecosystem.config.js DEPLOY-RUN-NOW.sh .env.production.example root@46.202.135.220:/var/www/imis/

# On VPS:
ssh root@46.202.135.220
bash /var/www/imis/DEPLOY-RUN-NOW.sh
```

## Local Readiness

| Item | Status |
|------|--------|
| npm run check | ✅ PASS |
| rev135-production-live stamp | ✅ |
| DEPLOY-RUN-NOW.sh | ✅ |
| All FINAL_* reports | ✅ |
| .env.production.example | ✅ imis_production |

## Verify After Deploy

```bash
pm2 list
curl -s https://www.theimis.com/api/health
curl -s https://www.theimis.com/api/build-info
```

Expect `"build_stamp":"rev135-production-live"`.
