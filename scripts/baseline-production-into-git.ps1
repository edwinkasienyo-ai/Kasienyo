# Baseline production snapshot into git (run from repo root)
# Pulls live files then commits — does NOT deploy to VPS.

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$key = Join-Path $env:USERPROFILE ".ssh\id_ed25519_imis"
if (-not (Test-Path $key)) { $key = Join-Path $env:USERPROFILE ".ssh\id_ed25519" }

$Files = @(
  "public/dashboard.html",
  "public/dashboard.js",
  "public/js/imis-dashboard-asset-rev.js",
  "public/js/imis-exam-workflow-pipeline.js",
  "public/js/dashboard-data.js",
  "src/app.js",
  "routes/dashboard-api.js",
  "routes/security-users.js",
  "ecosystem.config.js",
  "scripts/production-baseline-2026-07-23.env",
  "scripts/vps-rss-watch.sh",
  "scripts/apply-migration-030.js",
  "scripts/vps-deploy-v243-auth-me-fix.sh",
  "RUN-DEPLOY-V243-auth-me-fix.ps1"
)

Push-Location $Root
foreach ($f in $Files) {
  if ($f -notmatch "^scripts/production|^scripts/vps-rss|^scripts/apply|^scripts/vps-deploy|^RUN-DEPLOY") {
    $local = Join-Path $Root $f
    $dir = Split-Path $local -Parent
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    scp -i $key "${Remote}:/var/www/imis/$($f -replace '\\','/')" $local
    Write-Host "pulled $f"
  }
}

git add -A
git status --short
git commit -m "$( @'
Baseline production snapshot 2026-07-23 after v217-v243 hotfix deploys.

Captures live VPS state (241 HTML rev, partial v242 asset-rev) for rollback audit trail before further fixes.
'@ )"
Pop-Location
