# DEPLOY 1 ONLY — upload infra optimization files to VPS (no AA feature bundle).
# Usage: cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
#        .\RUN-DEPLOY-V590-deploy1-infra.ps1
$ErrorActionPreference = "Stop"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
if (-not (Test-Path $KEY)) { $KEY = "$env:USERPROFILE\.ssh\id_rsa" }
$VPS = "root@46.202.135.220"
$Remote = "/var/www/imis"
$Root = $PSScriptRoot

$files = @(
  "docker-compose.prod.yml",
  "ecosystem.config.js",
  "src/config/db.js",
  "src/bootstrap/middleware.js",
  "src/middleware/institutionSlowQueryLog.js",
  "routes/assessment-academic-api.js",
  "sql/migrations/034_vps_tenant_query_indexes.sql",
  "scripts/vps-disk-audit.sh",
  "scripts/vps-index-explain-audit.js",
  "scripts/vps-pre-deploy-safety.sh",
  "scripts/vps-deploy-1-infra-only.sh",
  "scripts/vps-emergency-recover.sh",
  "docs/VPS-SINGLE-NODE-CAPACITY.md"
)

Write-Host "Uploading Deploy 1 infra files to ${VPS}:${Remote} ..." -ForegroundColor Cyan
foreach ($rel in $files) {
  $local = Join-Path $Root $rel
  if (-not (Test-Path $local)) { Write-Host "SKIP missing $rel" -ForegroundColor Yellow; continue }
  $dir = Split-Path $rel -Parent
  if ($dir) {
    ssh -i $KEY -o StrictHostKeyChecking=no $VPS "mkdir -p ${Remote}/$($dir -replace '\\','/')"
  }
  scp -i $KEY -o StrictHostKeyChecking=no $local "${VPS}:${Remote}/$($rel -replace '\\','/')"
  Write-Host "  OK $rel"
}

Write-Host ""
Write-Host "=== Paste on VPS (SSH) in this order ===" -ForegroundColor Green
Write-Host @"
cd /var/www/imis
sed -i 's/\r$//' scripts/vps-*.sh
chmod +x scripts/vps-*.sh
bash scripts/vps-emergency-recover.sh
bash scripts/vps-pre-deploy-safety.sh
bash scripts/vps-deploy-1-infra-only.sh
"@
