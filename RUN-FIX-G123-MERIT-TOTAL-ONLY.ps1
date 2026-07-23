#Requires -Version 5.1

<#

.SYNOPSIS

  Fix Grade 1 Orange/Violet total-only marks and phantom 100s on G1-3 merit list.



.EXAMPLE

  powershell -ExecutionPolicy Bypass -File ".\RUN-FIX-G123-MERIT-TOTAL-ONLY.ps1"

#>

Set-StrictMode -Version Latest

$ErrorActionPreference = "Stop"



$Key = "$env:USERPROFILE\.ssh\id_ed25519_imis"

$VpsHost = "46.202.135.220"

$RemotePath = "/var/www/imis"

$RemoteHost = "root@$VpsHost"

$Root = if (Test-Path (Join-Path $PSScriptRoot "public\js\imis-merit-list-report.js")) { $PSScriptRoot } else { Split-Path $PSScriptRoot -Parent }

$Batch = "26-27-02-MT-ALL-001"

$Log = Join-Path $Root "logs\fix-g123-total-only-$(Get-Date -Format 'yyyyMMdd-HHmmss').log"

New-Item -ItemType Directory -Force -Path (Split-Path $Log) | Out-Null



$SshOpts = @("-i", $Key, "-o", "StrictHostKeyChecking=accept-new", "-o", "BatchMode=yes", "-o", "ConnectTimeout=30")



function Log([string]$m) {

  $line = "[$(Get-Date -Format 'HH:mm:ss')] $m"

  Write-Host $line

  Add-Content -Path $Log -Value $line

}



function Invoke-Ssh([string]$cmd, [string]$label) {

  Log $label

  $prev = $ErrorActionPreference

  $ErrorActionPreference = "Continue"

  try {

    $lines = & ssh @SshOpts $RemoteHost $cmd 2>&1

    foreach ($line in $lines) {

      $text = if ($line -is [System.Management.Automation.ErrorRecord]) { $line.ToString() } else { [string]$line }

      Write-Host $text

      Add-Content -Path $Log -Value $text

    }

  } finally {

    $ErrorActionPreference = $prev

  }

  if ($LASTEXITCODE -ne 0) { throw "$label failed (exit $LASTEXITCODE)" }

}



function Invoke-Scp([string]$local, [string]$remote, [string]$label) {

  Log $label

  & scp @SshOpts $local "${RemoteHost}:$remote"

  if ($LASTEXITCODE -ne 0) { throw "$label failed" }

}



Log "=== G1-3 Merit Fix v55 - cap 100, total-only TOT/Jumla ==="

Log "Batch: $Batch"

Log "Log: $Log"



Invoke-Ssh "mkdir -p '$RemotePath/public/js' '$RemotePath/public' '$RemotePath/src/services' '$RemotePath/scripts' '$RemotePath/scripts/data'" "Ensure remote dirs"



$files = @(

  @{ L = "public\js\imis-merit-list-report.js"; R = "$RemotePath/public/js/" },

  @{ L = "public\dashboard.html"; R = "$RemotePath/public/" },

  @{ L = "src\services\joelOminoLearningAreaGroups.js"; R = "$RemotePath/src/services/" },

  @{ L = "scripts\reconcile-csv-marks-joel.js"; R = "$RemotePath/scripts/" },

  @{ L = "scripts\audit-g123-composite-marks-joel.js"; R = "$RemotePath/scripts/" },

  @{ L = "scripts\fix-g123-merit-total-only-joel.js"; R = "$RemotePath/scripts/" },

  @{ L = "scripts\data\whole-school-marks-26-27-02-MT-ALL-001.csv"; R = "$RemotePath/scripts/data/" }

)



foreach ($f in $files) {

  $local = Join-Path $Root $f.L

  if (-not (Test-Path $local)) { throw "Missing: $local" }

  Invoke-Scp $local $f.R "Upload $($f.L)"

}



$remote = 'cd /var/www/imis && sed -i ''s/\r$//'' scripts/reconcile-csv-marks-joel.js scripts/audit-g123-composite-marks-joel.js scripts/fix-g123-merit-total-only-joel.js && NODE_NO_WARNINGS=1 node scripts/fix-g123-merit-total-only-joel.js --batch 26-27-02-MT-ALL-001 || true && NODE_NO_WARNINGS=1 node scripts/flush-moderation-cache.js || true && pm2 restart imis && sleep 10 && grep -o v55-g123-cap100-total-only public/js/imis-merit-list-report.js | head -1 && curl -sf http://127.0.0.1:5002/api/health && echo health_ok'



Invoke-Ssh $remote "Deploy, run fix on PM2 host, restart"



Log "=== COMPLETE ==="

Log "Hard refresh dashboard Ctrl+Shift+R then check Grade 1 Orange and Violet"

Write-Host ""

Write-Host ("Log saved: " + $Log) -ForegroundColor Green

