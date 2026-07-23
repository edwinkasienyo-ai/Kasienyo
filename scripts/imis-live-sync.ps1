param(
  [ValidateSet("ManualDeploy", "AutoDeploy", "LiveSync")]
  [string]$Mode = "ManualDeploy",
  [string]$VpsHost = "46.202.135.220",
  [string]$RemotePath = "/var/www/imis"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)

Write-Host "IMIS Deploy Sync — Mode: $Mode"
Write-Host "Step 1: Generate deployment impact report..."
node (Join-Path $root "scripts\generate-deployment-impact-report.js")

if ($Mode -eq "LiveSync") {
  Write-Warning "LiveSync pushes local changes directly to production. Ensure backup exists on VPS first."
  $confirm = Read-Host "Type YES to continue LiveSync"
  if ($confirm -ne "YES") { throw "LiveSync cancelled." }
}

Write-Host "Step 2: Run UPLOAD-AND-DEPLOY.ps1..."
& (Join-Path $root "UPLOAD-AND-DEPLOY.ps1")

Write-Host "Deploy sync complete. Verify https://www.theimis.com/dashboard.html cache bust."
