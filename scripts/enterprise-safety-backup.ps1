# THE-IMIS enterprise safety backup (Windows / localhost)
# Run BEFORE any major amendment: .\scripts\enterprise-safety-backup.ps1

param(
  [string]$ProjectRoot = (Split-Path -Parent $PSScriptRoot)
)

$ErrorActionPreference = "Stop"
$stamp = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH-mm-ssZ")
$backupRoot = Join-Path $ProjectRoot "backups\enterprise-safety-$stamp"

$dirs = @(
  "source",
  "database",
  "uploads",
  "storage",
  "env",
  "config",
  "logs"
)

foreach ($d in $dirs) {
  New-Item -ItemType Directory -Force -Path (Join-Path $backupRoot $d) | Out-Null
}

Write-Host "[enterprise-safety-backup] Target: $backupRoot"

# Source snapshot (robocopy - avoids Windows path limits on QuestionBank zip)
$sourceDest = Join-Path $backupRoot "source\app"
New-Item -ItemType Directory -Force -Path $sourceDest | Out-Null
robocopy $ProjectRoot $sourceDest /E /XD node_modules .git backups QuestionBank /NFL /NDL /NJH /NJS /nc /ns /np | Out-Null
Write-Host "[enterprise-safety-backup] Source copied to source\app (QuestionBank excluded - backup separately on VPS)"

# Env copies (no secrets committed)
foreach ($name in @(".env", ".env.local", ".env.production")) {
  $p = Join-Path $ProjectRoot $name
  if (Test-Path $p) {
    Copy-Item $p (Join-Path $backupRoot "env\$name") -Force
  }
}
Copy-Item (Join-Path $ProjectRoot ".env.example") (Join-Path $backupRoot "env\.env.example") -ErrorAction SilentlyContinue

# Uploads + storage
foreach ($folder in @("uploads", "storage")) {
  $src = Join-Path $ProjectRoot $folder
  if (Test-Path $src) {
    $dest = Join-Path $backupRoot $folder
    robocopy $src $dest /E /NFL /NDL /NJH /NJS /nc /ns /np | Out-Null
  }
}

# PM2 / NGINX hints
if (Test-Path (Join-Path $ProjectRoot "ecosystem.config.js")) {
  Copy-Item (Join-Path $ProjectRoot "ecosystem.config.js") (Join-Path $backupRoot "config\ecosystem.config.js")
}
if (Test-Path (Join-Path $ProjectRoot "deploy\nginx-themis-production.conf")) {
  Copy-Item (Join-Path $ProjectRoot "deploy\nginx-themis-production.conf") (Join-Path $backupRoot "config\nginx-themis-production.conf")
}

@"
THE-IMIS enterprise safety backup $stamp
Rollback:
1. Stop Node/PM2
2. Restore source from source\app (robocopy back to project root)
3. Restore uploads/ and storage/ folders
4. Restore .env from env\
5. npm ci --omit=dev && npm run enterprise:init && npm start
"@ | Set-Content (Join-Path $backupRoot "RECOVERY.txt")

Write-Host "[enterprise-safety-backup] Complete: $backupRoot"
