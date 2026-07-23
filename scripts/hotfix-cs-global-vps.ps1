# One-shot: fix "global is not defined" + Comprehensive (CS) code preview on live site
# Usage: .\scripts\hotfix-cs-global-vps.ps1

$VpsHost = "46.202.135.220"
$RemoteBase = "/var/www/imis"
$Root = Split-Path $PSScriptRoot -Parent

$publicFiles = @(
  "public\dashboard.html",
  "public\dashboard.js",
  "public\dashboard-photo-layout.js",
  "public\imis-browser-polyfill.js",
  "public\imis-frontend-guard.js"
)
$backendFiles = @(
  "src\app.js",
  "src\server.js",
  "src\config\registrationData.js",
  "src\services\platformQuestionBankFileService.js"
)

foreach ($f in ($publicFiles + $backendFiles)) {
  $local = Join-Path $Root $f
  if (-not (Test-Path $local)) { Write-Error "Missing $local"; exit 1 }
  $remote = "$RemoteBase/" + ($f -replace '\\', '/')
  Write-Host "Upload $f"
  scp -o StrictHostKeyChecking=accept-new $local "root@${VpsHost}:${remote}"
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

foreach ($paste in @("PASTE-FIX-CS-AND-GLOBAL-NOW.txt", "PASTE-FIX-502-QUICK-NOW.txt")) {
  $p = Join-Path $Root $paste
  if (Test-Path $p) {
    scp -o StrictHostKeyChecking=accept-new $p "root@${VpsHost}:${RemoteBase}/$paste"
  }
}

$remoteCmd = "cd ${RemoteBase}; bash PASTE-FIX-502-QUICK-NOW.txt; bash PASTE-FIX-CS-AND-GLOBAL-NOW.txt"
ssh -o StrictHostKeyChecking=accept-new "root@${VpsHost}" $remoteCmd

Write-Host ""
Write-Host "Done. Hard refresh dashboard (Ctrl+Shift+R)."
Write-Host "Register institution: Level Comprehensive (CS) -> code like 047/CS/001 (not gray Auto)."
