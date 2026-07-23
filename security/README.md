# THE-IMIS Security Testing Framework

Automated penetration testing and continuous security auditing for **THE-IMIS** (all institutions, multi-tenant).

## One-command run (recommended)

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"

# Deploy system-wide + Tier 1 checks + executive report
powershell -ExecutionPolicy Bypass -File "RUN-IMIS-COMPLETE.ps1"

# First-time tool install + full run
powershell -ExecutionPolicy Bypass -File "RUN-IMIS-COMPLETE.ps1" -InstallTools

# After deploy — staging active scans only (never production)
powershell -ExecutionPolicy Bypass -File "RUN-IMIS-COMPLETE.ps1" -SkipDeploy -StagingUrl "https://staging.theimis.com"
```

## Step-by-step scripts

| Step | Script | Environment |
|------|--------|-------------|
| 1 | `security\install\install-security-toolkit.ps1` | Local (once) |
| 2 | `RUN-DEPLOY-FULL-SYSTEM.ps1` | Production VPS |
| 3 | `security\scripts\run-tier1-header-check.ps1` | Production (passive) |
| 4 | `security\scripts\run-tier1-passive-scan.ps1` | Production (ZAP passive) |
| 5 | `security\scripts\run-full-security-audit.ps1 -Tier1Only` | Production |
| 6 | `security\scripts\run-staging-active-scan.ps1 -StagingUrl ...` | **Staging only** |
| 7 | `security\scripts\generate-executive-report.ps1` | Local |

## Phases 1–15 mapping

| Phase | Deliverable | Script / location |
|-------|-------------|-------------------|
| 1 | Install ZAP, Nmap, Nikto, ffuf, Newman | `security/install/install-security-toolkit.ps1` |
| 2 | Folder structure | `security/scripts/init-security-structure.ps1` |
| 3 | Test account templates (24 roles) | `security/test-users/test-users.template.json` |
| 4–5 | ZAP contexts, passive baseline | `security/zap/imis-baseline-scan.yaml` |
| 6–7 | Crawl + passive scan | `run-tier1-passive-scan.ps1`, `run-tier1-header-check.ps1` |
| 8 | Active pentest | `run-staging-active-scan.ps1` (**staging only**) |
| 9 | RBAC matrix | `security/scripts/run-rbac-matrix.js` |
| 10–11 | Finance / exam logic | `security/scripts/run-business-logic-tests.js` |
| 12 | Performance | Add k6/Locust under `security/test-data/` (future) |
| 13 | Reports HTML/JSON/MD | `generate-executive-report.ps1`, `security/reports/` |
| 14 | Auto-remediation | Tier 1 fixes in `src/app.js`, nginx — PR workflow |
| 15 | CI regression | `.github/workflows/security-scan.yml`, `compare-scan-baselines.ps1` |

## Production safety rule

**Active scans, injection fuzzing, RBAC abuse, and business-logic attacks never run against production.**

Production gets:
- Header verification (`run-tier1-header-check.ps1`)
- Passive ZAP baseline
- npm audit + secret grep

Staging requires `STAGING_URL` with seeded test data from `test-users.template.json`.

## Tier 1 ZAP fixes (Jul 2026 — 9 findings)

Applied in:
- `deploy/nginx-themis-production.conf` — HSTS, CSP, Cache-Control, security headers on static/uploads
- `deploy/nginx-snippet-security-headers.conf`
- `public/index.html` — Font Awesome SRI
- `public/main.js` — neutralized client strings
- `src/app.js` — CSP without `unsafe-inline` when `ENABLE_CSP=true`
- `src/services/institutionProvisioningService.js` — module grants query fix (`status` column removed)

Re-verify after deploy:

```powershell
powershell -ExecutionPolicy Bypass -File "security\scripts\run-tier1-header-check.ps1"
powershell -ExecutionPolicy Bypass -File "security\scripts\run-tier1-passive-scan.ps1"
```

## Related docs

- `security/remediation/THE-IMIS_Security_Hardening_Phase2_Directive.md`
- ZAP PDF reports: save to `security/reports/pdf/`
