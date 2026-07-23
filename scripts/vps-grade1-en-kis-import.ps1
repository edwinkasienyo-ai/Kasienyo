param(
  [ValidateSet("parse-only", "dry-run", "import", "import-no-mod")]
  [string]$Action = "import",
  [string]$VpsHost = "46.202.135.220",
  [string]$RemotePath = "/var/www/imis"
)

$ErrorActionPreference = "Stop"
$Root = Split-Path $PSScriptRoot -Parent

$files = @(
  "scripts/vps-import-grade1-en-kis.sh",
  "scripts/import-grade1-en-kis-marks.js",
  "scripts/grade1-en-kis-import-helpers.js",
  "src/services/joelOminoLearningAreaGroups.js",
  "src/services/examWorkflowPipelineService.js"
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

Write-Host "Running VPS import action: $Action"
ssh -o StrictHostKeyChecking=accept-new "root@${VpsHost}" "cd $RemotePath && sed -i 's/\r$//' scripts/vps-import-grade1-en-kis.sh && bash scripts/vps-import-grade1-en-kis.sh $Action"
if ($LASTEXITCODE -ne 0) { exit 1 }
Write-Host "Done. Merit UI: https://www.theimis.com/ (batch 26-27-02-MT-ALL-001, filter Grade 1)"
