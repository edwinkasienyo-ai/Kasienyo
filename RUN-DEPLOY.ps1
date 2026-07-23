# IMIS production deploy — run from ANY folder using the full path below.
# Example:
#   & "C:\Users\PSC-0013\Desktop\BASIC EDUCATION\RUN-DEPLOY.ps1"
param(
  [switch]$SkipUpload
)

$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$InnerScript = Join-Path $ProjectRoot "RUN-DEPLOY-675-FIX-ALL.ps1"

if (-not (Test-Path $InnerScript)) {
  Write-Host ""
  Write-Host "ERROR: IMIS project folder not found." -ForegroundColor Red
  Write-Host "Expected: $InnerScript" -ForegroundColor Yellow
  Write-Host ""
  Write-Host "Run this exact command (copy/paste):" -ForegroundColor Cyan
  Write-Host '  & "C:\Users\PSC-0013\Desktop\BASIC EDUCATION\RUN-DEPLOY.ps1"' -ForegroundColor White
  Write-Host ""
  exit 1
}

Write-Host "Deploy root: $ProjectRoot" -ForegroundColor DarkGray
& $InnerScript @PSBoundParameters
