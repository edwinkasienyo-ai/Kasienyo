# Deploy ALL marks entry + comprehensive school LA fixes to Hostinger VPS
# Usage (PowerShell):
#   cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
#   .\HOTFIX-DEPLOY-MARKS-ENTRY-TO-VPS.ps1

$VPS = "46.202.135.220"
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$Root = $PSScriptRoot

$files = @(
  @{ Local = "public\dashboard.html"; Remote = "/var/www/imis/public/dashboard.html" },
  @{ Local = "public\js\imis-exam-workflow-pipeline.js"; Remote = "/var/www/imis/public/js/imis-exam-workflow-pipeline.js" },
  @{ Local = "public\css\imis-amendments-rev550.css"; Remote = "/var/www/imis/public/css/imis-amendments-rev550.css" },
  @{ Local = "src\services\examWorkflowPipelineService.js"; Remote = "/var/www/imis/src/services/examWorkflowPipelineService.js" },
  @{ Local = "routes\exam-workflow-pipeline.js"; Remote = "/var/www/imis/routes/exam-workflow-pipeline.js" }
)

foreach ($item in $files) {
  $localPath = Join-Path $Root $item.Local
  if (-not (Test-Path $localPath)) {
    Write-Error "Missing file: $localPath"
    exit 1
  }
  Write-Host "Uploading $($item.Local) -> $($item.Remote)"
  scp -i $KEY -o StrictHostKeyChecking=accept-new $localPath "root@${VPS}:$($item.Remote)"
  if ($LASTEXITCODE -ne 0) {
    Write-Error "SCP failed for $($item.Local)"
    exit 1
  }
}

Write-Host "Restarting app on VPS..."
ssh -i $KEY -o StrictHostKeyChecking=accept-new "root@$VPS" "cd /var/www/imis && pm2 restart imis"

Write-Host ""
Write-Host "DONE. Hard-refresh: Ctrl+Shift+R on https://www.theimis.com/dashboard.html"
