param(
  [ValidateSet("dry-run", "apply", "sync-only")]
  [string]$Action = "dry-run",
  [string]$VpsHost = "46.202.135.220",
  [string]$RemotePath = "/var/www/imis"
)

$ErrorActionPreference = "Stop"
$Root = Split-Path $PSScriptRoot -Parent

$files = @(
  "scripts/vps-grade5-sst-sstre-merge.sh",
  "scripts/audit-merge-grade5-sst-sstre-joel.js",
  "src/services/joelOminoLearningAreaGroups.js",
  "src/services/examWorkflowPipelineService.js",
  "src/utils/gradeLabels.js"
)

function Convert-ToLf([string]$Path) {
  $text = [System.IO.File]::ReadAllText($Path)
  $text = $text -replace "`r`n", "`n"
  $text = $text -replace "`r", ""
  $utf8 = New-Object System.Text.UTF8Encoding $false
  [System.IO.File]::WriteAllText($Path, $text, $utf8)
}

foreach ($rel in $files) {
  $local = Join-Path $Root ($rel -replace "/", "\\")
  if (-not (Test-Path $local)) { throw "Missing $local" }
  Convert-ToLf $local
  $remote = "$RemotePath/" + ($rel -replace "\\", "/")
  Write-Host "Uploading $rel -> $remote"
  scp -o StrictHostKeyChecking=accept-new $local "root@${VpsHost}:$remote"
  if ($LASTEXITCODE -ne 0) { exit 1 }
}

Write-Host "Running VPS Grade 5 SST/SSTRE merge action: $Action"
ssh -o StrictHostKeyChecking=accept-new "root@${VpsHost}" "cd $RemotePath && sed -i 's/\r$//' scripts/vps-grade5-sst-sstre-merge.sh && bash scripts/vps-grade5-sst-sstre-merge.sh $Action"
if ($LASTEXITCODE -ne 0) { exit 1 }
Write-Host "Done. Check merit list for Joel Omino Grade 5 batches on https://www.theimis.com/"
