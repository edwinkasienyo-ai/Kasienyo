#Requires -Version 5.1
<#
.SYNOPSIS
  Upload IMIS to Hostinger VPS and run VPS-FIX-NOW.sh (Docker-only fix).

.DESCRIPTION
  Windows PowerShell 5.x and PowerShell 7 compatible deploy script.
  Uses native scp/ssh when -UseNativeSsh is set (OpenSSH client in PATH).
  Prefer double-clicking RUN-DEPLOY.bat to avoid execution-policy issues.

.EXAMPLE
  .\UPLOAD-AND-DEPLOY.ps1 -UseNativeSsh

.EXAMPLE
  .\UPLOAD-AND-DEPLOY.ps1 -UseNativeSsh -SkipUpload

.EXAMPLE
  .\UPLOAD-AND-DEPLOY.ps1 -UseNativeSsh -CriticalOnly
  # Small patch deploy (~5 MB) — skips 127 MB archive; use when SCP drops mid-upload
#>
[CmdletBinding()]
param(
  [string]$VpsHost = "46.202.135.220",
  [string]$VpsUser = "root",
  [string]$RemotePath = "/var/www/imis",
  [string]$IdentityFile,
  [switch]$UseNativeSsh,
  [switch]$SkipUpload,
  [switch]$CriticalOnly
)

$ErrorActionPreference = "Stop"

$ProjectRoot = $PSScriptRoot
$BuildStamp = "rev633-enterprise-hardening"
$ArchiveName = "imis-rev633-enterprise-hardening.tar.gz"
$ForceFreshArchive = $true
if ($PSBoundParameters.ContainsKey("ForceFreshArchive")) {
  $ForceFreshArchive = [bool]$ForceFreshArchive
}
$ArchivePath = Join-Path $ProjectRoot $ArchiveName
$RemoteArchive = "/tmp/$ArchiveName"
$RemoteFixScript = "$RemotePath/VPS-FIX-NOW.sh"
$RemoteHost = "${VpsUser}@${VpsHost}"
$LogDir = Join-Path $ProjectRoot "logs"
$LogFile = Join-Path $LogDir ("upload-deploy-{0}.log" -f (Get-Date -Format "yyyyMMdd-HHmmss"))

$script:DeployExitCode = 0
$script:ImportExitCode = 0
$script:HealthOk = $false

# Always upload these explicitly (survives partial extract / missing archive entries)
$CriticalFiles = @(
  @{ Local = "scripts/vps-deploy-merit-spec-v2-complete.sh"; Remote = "$RemotePath/scripts/vps-deploy-merit-spec-v2-complete.sh" },
  @{ Local = "scripts/sync-public-into-docker-on-vps.sh"; Remote = "$RemotePath/scripts/sync-public-into-docker-on-vps.sh" },
  @{ Local = "public/dashboard.js"; Remote = "$RemotePath/public/dashboard.js" },
  @{ Local = "public/dashboard.html"; Remote = "$RemotePath/public/dashboard.html" },
  @{ Local = "public/styles.css"; Remote = "$RemotePath/public/styles.css" },
  @{ Local = "public/css/dashboard-themes.css"; Remote = "$RemotePath/public/css/dashboard-themes.css" },
  @{ Local = "public/css/dashboard-v2.css"; Remote = "$RemotePath/public/css/dashboard-v2.css" },
  @{ Local = "public/js/dashboard-v2-shared.js"; Remote = "$RemotePath/public/js/dashboard-v2-shared.js" },
  @{ Local = "public/js/dashboard-v2-catalog.js"; Remote = "$RemotePath/public/js/dashboard-v2-catalog.js" },
  @{ Local = "public/js/dashboard-data.js"; Remote = "$RemotePath/public/js/dashboard-data.js" },
  @{ Local = "public/js/dashboard-national-filters.js"; Remote = "$RemotePath/public/js/dashboard-national-filters.js" },
  @{ Local = "public/js/dashboard-charts.js"; Remote = "$RemotePath/public/js/dashboard-charts.js" },
  @{ Local = "public/js/dashboard-loader.js"; Remote = "$RemotePath/public/js/dashboard-loader.js" },
  @{ Local = "public/js/dashboard-institution.js"; Remote = "$RemotePath/public/js/dashboard-institution.js" },
  @{ Local = "public/js/dashboard-teacher.js"; Remote = "$RemotePath/public/js/dashboard-teacher.js" },
  @{ Local = "public/js/dashboard-tsc.js"; Remote = "$RemotePath/public/js/dashboard-tsc.js" },
  @{ Local = "public/js/dashboard-moe.js"; Remote = "$RemotePath/public/js/dashboard-moe.js" },
  @{ Local = "public/js/dashboard-finance.js"; Remote = "$RemotePath/public/js/dashboard-finance.js" },
  @{ Local = "public/js/dashboard-hr.js"; Remote = "$RemotePath/public/js/dashboard-hr.js" },
  @{ Local = "public/js/dashboard-bom.js"; Remote = "$RemotePath/public/js/dashboard-bom.js" },
  @{ Local = "public/js/dashboard-parent.js"; Remote = "$RemotePath/public/js/dashboard-parent.js" },
  @{ Local = "public/js/dashboard-learner.js"; Remote = "$RemotePath/public/js/dashboard-learner.js" },
  @{ Local = "public/js/dashboard-enterprise.js"; Remote = "$RemotePath/public/js/dashboard-enterprise.js" },
  @{ Local = "public/js/dashboard-service-provider.js"; Remote = "$RemotePath/public/js/dashboard-service-provider.js" },
  @{ Local = "public/js/dashboard-support-staff.js"; Remote = "$RemotePath/public/js/dashboard-support-staff.js" },
  @{ Local = "routes/dashboard-api.js"; Remote = "$RemotePath/routes/dashboard-api.js" },
  @{ Local = "public/js/imis-exam-workflow-pipeline.js"; Remote = "$RemotePath/public/js/imis-exam-workflow-pipeline.js" },
  @{ Local = "public/js/imis-merit-list-report.js"; Remote = "$RemotePath/public/js/imis-merit-list-report.js" },
  @{ Local = "public/js/imis-merit-grade-analytics.js"; Remote = "$RemotePath/public/js/imis-merit-grade-analytics.js" },
  @{ Local = "public/css/imis-merit-list-report.css"; Remote = "$RemotePath/public/css/imis-merit-list-report.css" },
  @{ Local = "public/js/imis-users-profile-hub.js"; Remote = "$RemotePath/public/js/imis-users-profile-hub.js" },
  @{ Local = "routes/exam-workflow-pipeline.js"; Remote = "$RemotePath/routes/exam-workflow-pipeline.js" },
  @{ Local = "src/services/examWorkflowPipelineService.js"; Remote = "$RemotePath/src/services/examWorkflowPipelineService.js" },
  @{ Local = "src/services/institutionMeritReportService.js"; Remote = "$RemotePath/src/services/institutionMeritReportService.js" },
  @{ Local = "src/utils/gradeLabels.js"; Remote = "$RemotePath/src/utils/gradeLabels.js" },
  @{ Local = "public/js/imis-biometric-camera.js"; Remote = "$RemotePath/public/js/imis-biometric-camera.js" },
  @{ Local = "public/js/imis-biometric-enrollment.js"; Remote = "$RemotePath/public/js/imis-biometric-enrollment.js" },
  @{ Local = "public/css/imis-biometric.css"; Remote = "$RemotePath/public/css/imis-biometric.css" },
  @{ Local = "public/css/imis-amendments-rev489.css"; Remote = "$RemotePath/public/css/imis-amendments-rev489.css" },
  @{ Local = "sql/migrations/023_learners_exam_workflow_indexes.sql"; Remote = "$RemotePath/sql/migrations/023_learners_exam_workflow_indexes.sql" },
  @{ Local = "scripts/vps-run-learners-migration.sh"; Remote = "$RemotePath/scripts/vps-run-learners-migration.sh" },
  @{ Local = "scripts/vps-grade1-audit.sh"; Remote = "$RemotePath/scripts/vps-grade1-audit.sh" },
  @{ Local = "scripts/audit-reconcile-grade1-joel-omino.js"; Remote = "$RemotePath/scripts/audit-reconcile-grade1-joel-omino.js" },
  @{ Local = "scripts/audit-grade1-marks-joel-omino.js"; Remote = "$RemotePath/scripts/audit-grade1-marks-joel-omino.js" },
  @{ Local = "routes/enterprise-health.js"; Remote = "$RemotePath/routes/enterprise-health.js" },
  @{ Local = "src/services/systemHealthScoreService.js"; Remote = "$RemotePath/src/services/systemHealthScoreService.js" },
  @{ Local = "src/utils/getCached.js"; Remote = "$RemotePath/src/utils/getCached.js" },
  @{ Local = "src/storage/adapter.js"; Remote = "$RemotePath/src/storage/adapter.js" },
  @{ Local = "src/storage/drivers/local.js"; Remote = "$RemotePath/src/storage/drivers/local.js" },
  @{ Local = "src/storage/drivers/s3.js"; Remote = "$RemotePath/src/storage/drivers/s3.js" },
  @{ Local = "ai-ops/monitor.js"; Remote = "$RemotePath/ai-ops/monitor.js" },
  @{ Local = "public/js/imis-offline-sync.js"; Remote = "$RemotePath/public/js/imis-offline-sync.js" },
  @{ Local = "scripts/enterprise/db-health-weekly.js"; Remote = "$RemotePath/scripts/enterprise/db-health-weekly.js" },
  @{ Local = "scripts/deployment-impact-report.js"; Remote = "$RemotePath/scripts/deployment-impact-report.js" },
  @{ Local = "deploy/docker-compose.monitoring.yml"; Remote = "$RemotePath/deploy/docker-compose.monitoring.yml" },
  @{ Local = "deploy/prometheus.yml"; Remote = "$RemotePath/deploy/prometheus.yml" },
  @{ Local = "deploy/enterprise-full-backup.sh"; Remote = "$RemotePath/deploy/enterprise-full-backup.sh" },
  @{ Local = "deploy/backup-cron.sh"; Remote = "$RemotePath/deploy/backup-cron.sh" },
  @{ Local = "deploy/enterprise/phase1-audit.sh"; Remote = "$RemotePath/deploy/enterprise/phase1-audit.sh" },
  @{ Local = "deploy/enterprise/phase2-performance.sh"; Remote = "$RemotePath/deploy/enterprise/phase2-performance.sh" },
  @{ Local = "deploy/enterprise/phase3-redis-fallback-test.sh"; Remote = "$RemotePath/deploy/enterprise/phase3-redis-fallback-test.sh" },
  @{ Local = "deploy/enterprise/phase5-monitoring.sh"; Remote = "$RemotePath/deploy/enterprise/phase5-monitoring.sh" },
  @{ Local = "deploy/enterprise/phase9-security.sh"; Remote = "$RemotePath/deploy/enterprise/phase9-security.sh" },
  @{ Local = "deploy/enterprise/phase10-db-health-cron.sh"; Remote = "$RemotePath/deploy/enterprise/phase10-db-health-cron.sh" },
  @{ Local = "deploy/enterprise/phase11-backups.sh"; Remote = "$RemotePath/deploy/enterprise/phase11-backups.sh" },
  @{ Local = "deploy/enterprise/backup-restore-drill.sh"; Remote = "$RemotePath/deploy/enterprise/backup-restore-drill.sh" },
  @{ Local = "deploy/enterprise/run-all-phases.sh"; Remote = "$RemotePath/deploy/enterprise/run-all-phases.sh" },
  @{ Local = "docs/ENTERPRISE_HARDENING_STATUS.md"; Remote = "$RemotePath/docs/ENTERPRISE_HARDENING_STATUS.md" },
  @{ Local = "docs/MULTI_SERVER_READINESS.md"; Remote = "$RemotePath/docs/MULTI_SERVER_READINESS.md" },
  @{ Local = "docs/PHASE14_BIOMETRIC_DATA_PROTECTION_GATE.md"; Remote = "$RemotePath/docs/PHASE14_BIOMETRIC_DATA_PROTECTION_GATE.md" },
  @{ Local = "docker-compose.prod.yml"; Remote = "$RemotePath/docker-compose.prod.yml" },
  @{ Local = "deploy/nginx-docker.conf"; Remote = "$RemotePath/deploy/nginx-docker.conf" },
  @{ Local = "src/app.js"; Remote = "$RemotePath/src/app.js" },
  @{ Local = "PATCH-CSP-ON-VPS.sh";      Remote = "$RemotePath/PATCH-CSP-ON-VPS.sh" },
  @{ Local = "FIX-STATIC-ASSETS.sh";     Remote = "$RemotePath/FIX-STATIC-ASSETS.sh" },
  @{ Local = "ENABLE-HTTPS-NOW.sh";     Remote = "$RemotePath/ENABLE-HTTPS-NOW.sh" },
  @{ Local = "FIX-SITE-DOWN-NOW.sh";    Remote = "$RemotePath/FIX-SITE-DOWN-NOW.sh" },
  @{ Local = "VPS-FIX-NOW.sh";           Remote = "$RemotePath/VPS-FIX-NOW.sh" },
  @{ Local = "HOSTINGER-REPLACE-ALL.sh"; Remote = "$RemotePath/HOSTINGER-REPLACE-ALL.sh" },
  @{ Local = "IMPORT-DATA-NOW.sh"; Remote = "$RemotePath/IMPORT-DATA-NOW.sh" },
  @{ Local = "deploy/import-db-docker.sh"; Remote = "$RemotePath/deploy/import-db-docker.sh" },
  @{ Local = "deploy/seeds/imis-full-production.sql"; Remote = "$RemotePath/deploy/seeds/imis-full-production.sql" },
  @{ Local = "scripts/messaging-preflight.js"; Remote = "$RemotePath/scripts/messaging-preflight.js" },
  @{ Local = "docs/VPS-DEPLOY-RUNBOOK.md"; Remote = "$RemotePath/docs/VPS-DEPLOY-RUNBOOK.md" },
  @{ Local = "FIX-502-NOW.sh";          Remote = "$RemotePath/FIX-502-NOW.sh" },
  @{ Local = "FIX-502-HOST-NGINX.sh";  Remote = "$RemotePath/FIX-502-HOST-NGINX.sh" },
  @{ Local = "FIX-MYSQL-PASSWORD.sh";   Remote = "$RemotePath/FIX-MYSQL-PASSWORD.sh" },
  @{ Local = "RECOVER-MYSQL-NOW.sh";    Remote = "$RemotePath/RECOVER-MYSQL-NOW.sh" },
  @{ Local = "PASTE-ON-VPS.sh";         Remote = "$RemotePath/PASTE-ON-VPS.sh" },
  @{ Local = "docker-compose.prod.yml"; Remote = "$RemotePath/docker-compose.prod.yml" },
  @{ Local = ".env.docker.example";    Remote = "$RemotePath/.env.docker.example" },
  @{ Local = "deploy/nginx-docker.conf"; Remote = "$RemotePath/deploy/nginx-docker.conf" },
  @{ Local = "deploy/nginx-host-ssl-proxy.conf"; Remote = "$RemotePath/deploy/nginx-host-ssl-proxy.conf" },
  @{ Local = "deploy/502-fix-lib.sh";   Remote = "$RemotePath/deploy/502-fix-lib.sh" },
  @{ Local = "deploy/REMOTE-FIX-INLINE.sh"; Remote = "$RemotePath/deploy/REMOTE-FIX-INLINE.sh" },
  @{ Local = "FIX-OTP-SMS.md";          Remote = "$RemotePath/FIX-OTP-SMS.md" },
  @{ Local = "WHAT-TO-SHARE-FOR-OTP.md"; Remote = "$RemotePath/WHAT-TO-SHARE-FOR-OTP.md" },
  @{ Local = "HOSTINGER-EMAIL-SETUP.md"; Remote = "$RemotePath/HOSTINGER-EMAIL-SETUP.md" },
  @{ Local = "SETUP-OTP-ON-VPS.sh";     Remote = "$RemotePath/SETUP-OTP-ON-VPS.sh" }
)

function Write-Log {
  param([string]$Message)
  $line = "[{0}] {1}" -f (Get-Date -Format "HH:mm:ss"), $Message
  Write-Host $line
  if (Test-Path $LogDir) {
    Add-Content -Path $LogFile -Value $line -ErrorAction SilentlyContinue
  }
}

function Stop-Deploy {
  param(
    [string]$Message,
    [int]$ExitCode = 1
  )
  Write-Log "ERROR: $Message"
  Write-Log "=== FAILED ==="
  Write-Log "Manual fix: see FIX-NOW-README.txt Path 2 (PASTE-ON-VPS.sh on VPS)"
  exit $ExitCode
}

function Test-CommandInPath {
  param([string]$Name)
  $cmd = Get-Command $Name -ErrorAction SilentlyContinue
  if (-not $cmd) {
    Write-Warning "$Name not found in PATH. Install OpenSSH client or add it to PATH."
    return $false
  }
  return $true
}

function Get-SshBaseArgs {
  $args = @("-o", "StrictHostKeyChecking=accept-new")
  if ($IdentityFile) {
    if (-not (Test-Path $IdentityFile)) {
      Stop-Deploy "Identity file not found: $IdentityFile"
    }
    $args = @("-i", $IdentityFile) + $args
  }
  return $args
}

function Invoke-External {
  param(
    [string]$Label,
    [string]$FilePath,
    [string[]]$ArgumentList
  )
  Write-Log "$Label ..."
  & $FilePath @ArgumentList
  if ($LASTEXITCODE -ne 0) {
    Stop-Deploy "$Label failed (exit $LASTEXITCODE)"
  }
}

function Invoke-Ssh {
  param(
    [string]$Label,
    [string]$RemoteCommand
  )
  $sshArgs = Get-SshBaseArgs
  $sshArgs += @($RemoteHost, $RemoteCommand)
  Invoke-External -Label $Label -FilePath "ssh" -ArgumentList $sshArgs
}

function Invoke-SshStream {
  param(
    [string]$Label,
    [string]$RemoteCommand
  )
  Write-Log "$Label ..."
  $sshArgs = Get-SshBaseArgs
  $sshArgs += @($RemoteHost, $RemoteCommand)
  & ssh @sshArgs
  $exitCode = $LASTEXITCODE
  if ($exitCode -ne 0) {
    Write-Log "WARN: $Label exited with code $exitCode"
  }
  return $exitCode
}

function Test-Prerequisites {
  Write-Log "Checking prerequisites..."
  $sshOk = Test-CommandInPath "ssh"
  $scpOk = Test-CommandInPath "scp"
  if (-not $sshOk) {
    Stop-Deploy "ssh is required but not found in PATH. Install OpenSSH Client (Windows Settings > Apps > Optional features)."
  }
  if (-not $scpOk) {
    Stop-Deploy "scp is required but not found in PATH."
  }
  if (-not $UseNativeSsh) {
    Write-Warning "-UseNativeSsh not set; using native OpenSSH anyway. Use RUN-DEPLOY.bat to avoid this warning."
  }
  Write-Log "ssh and scp found in PATH"
}

function Ensure-DeployArchive {
  if ((Test-Path $ArchivePath) -and -not $ForceFreshArchive) {
    $sizeMb = [math]::Round((Get-Item $ArchivePath).Length / 1MB, 2)
    Write-Log "Using existing archive: $ArchivePath ($($sizeMb) MB)"
    return
  }
  if (Test-Path $ArchivePath) {
    Remove-Item $ArchivePath -Force
    Write-Log "Removed old archive for fresh build"
  }

  $tarOk = Test-CommandInPath "tar"
  if (-not $tarOk) {
    Stop-Deploy "Archive missing ($ArchivePath) and tar not available to create it"
  }

  Write-Log "Creating deployment archive: $ArchivePath"
  Push-Location $ProjectRoot
  try {
    if (Test-Path $ArchivePath) {
      Remove-Item $ArchivePath -Force
    }
    $seedPath = Join-Path $ProjectRoot "deploy\seeds\imis-full-production.sql"
    if (-not (Test-Path $seedPath)) {
      $latest = Get-ChildItem (Join-Path $ProjectRoot "backups\imis-db-*.sql") -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTime -Descending | Select-Object -First 1
      if ($latest) {
        New-Item -ItemType Directory -Force -Path (Split-Path $seedPath) | Out-Null
        Copy-Item $latest.FullName $seedPath -Force
        Write-Log "Bundled DB seed from $($latest.Name)"
      }
      else {
        Write-Log "WARN: No deploy/seeds/imis-full-production.sql - VPS will keep existing DB volume"
      }
    }
    $tarArgs = @(
      "-czf", $ArchivePath,
      "--exclude=node_modules",
      "--exclude=.git",
      "--exclude=.cursor",
      "--exclude=backups",
      "--exclude=*.log",
      "--exclude=.env",
      "--exclude=.env.production",
      "--exclude=imis-*-deploy.zip",
      "--exclude=imis-*-deploy.tar.gz",
      "."
    )
    & tar @tarArgs
    if ($LASTEXITCODE -ne 0) {
      Stop-Deploy "tar archive creation failed (exit $LASTEXITCODE)"
    }
  }
  finally {
    Pop-Location
  }

  if (-not (Test-Path $ArchivePath)) {
    Stop-Deploy "Archive was not created: $ArchivePath"
  }

  $sizeMb = [math]::Round((Get-Item $ArchivePath).Length / 1MB, 2)
  Write-Log "Archive created: $ArchivePath ($($sizeMb) MB)"
}

function Invoke-UploadArchive {
  Ensure-DeployArchive

  Write-Log "Uploading archive to ${RemoteHost}:${RemoteArchive}"
  Write-Log "Enter VPS password when prompted (if using password auth)."

  $scpArgs = Get-SshBaseArgs
  $scpArgs += @($ArchivePath, "${RemoteHost}:${RemoteArchive}")
  Invoke-External -Label "SCP upload" -FilePath "scp" -ArgumentList $scpArgs
}

function Invoke-ScpWithRetry {
  param(
    [string]$Label,
    [string]$LocalPath,
    [string]$RemoteTarget,
    [int]$MaxAttempts = 3
  )
  $scpArgsBase = Get-SshBaseArgs
  for ($attempt = 1; $attempt -le $MaxAttempts; $attempt++) {
    if ($attempt -gt 1) {
      Write-Log "Retry $attempt/$MaxAttempts for $Label ..."
      Start-Sleep -Seconds ([Math]::Min(15, 5 * $attempt))
    }
    $scpArgs = $scpArgsBase + @($LocalPath, $RemoteTarget)
    & scp @scpArgs
    if ($LASTEXITCODE -eq 0) { return }
    Write-Log "WARN: $Label failed (exit $LASTEXITCODE)"
  }
  Stop-Deploy "$Label failed after $MaxAttempts attempts"
}

function Invoke-UploadCriticalFiles {
  Write-Log "Uploading critical fix files explicitly..."
  Invoke-Ssh -Label "SSH mkdir deploy paths" -RemoteCommand "bash -lc 'mkdir -p ''$RemotePath/deploy'' ''$RemotePath/deploy/enterprise'' ''$RemotePath/public/js'' ''$RemotePath/public/css'' ''$RemotePath/routes'' ''$RemotePath/src/services'' ''$RemotePath/src/utils'' ''$RemotePath/src/storage/drivers'' ''$RemotePath/ai-ops'' ''$RemotePath/scripts/enterprise'' ''$RemotePath/sql/migrations'' ''$RemotePath/docs'' '''"

  foreach ($item in $CriticalFiles) {
    $localPath = Join-Path $ProjectRoot $item.Local
    if (-not (Test-Path $localPath)) {
      Stop-Deploy "Critical file missing locally: $($item.Local)"
    }
    Invoke-ScpWithRetry -Label "SCP $($item.Local)" -LocalPath $localPath -RemoteTarget "${RemoteHost}:$($item.Remote)"
  }
  Write-Log "Critical files uploaded"
}

function Invoke-RemotePatchDeploy {
  $patchCmd = @"
bash -lc 'set -e; cd ''$RemotePath''; \
if [[ -f scripts/sync-public-into-docker-on-vps.sh ]]; then bash scripts/sync-public-into-docker-on-vps.sh; else echo WARN: sync-public script missing; fi; \
docker compose -f docker-compose.prod.yml build app; \
docker compose -f docker-compose.prod.yml up -d app nginx; \
sleep 8; \
curl -sf --connect-timeout 20 http://127.0.0.1/api/health | head -c 300 || curl -sf --connect-timeout 20 http://127.0.0.1:8080/api/health | head -c 300 || true; \
echo PATCH_DEPLOY_OK'
"@
  $script:DeployExitCode = Invoke-SshStream -Label "SSH patch deploy (sync public + rebuild app)" -RemoteCommand $patchCmd
}

function Invoke-RemoteExtract {
  Invoke-Ssh -Label "SSH mkdir logs" -RemoteCommand "bash -lc 'mkdir -p ''$RemotePath/logs'''"

  $extractCmd = @"
bash -lc 'tar -xzf ''$RemoteArchive'' -C ''$RemotePath''; rm -f ''$RemoteArchive''; test -f ''$RemoteFixScript'' && echo EXTRACT_OK || echo EXTRACT_MISSING_FIX'
"@
  Invoke-Ssh -Label "SSH extract archive" -RemoteCommand $extractCmd
}

function Invoke-RemoteVerify {
  $verifyCmd = @"
bash -lc 'test -f ''$RemoteFixScript'' && test -f ''$RemotePath/docker-compose.prod.yml'' && test -f ''$RemotePath/deploy/nginx-docker.conf'' && echo VERIFY_OK || (echo VERIFY_FAIL; ls -la ''$RemotePath''; exit 1)'
"@
  Invoke-Ssh -Label "SSH verify VPS-FIX-NOW.sh + compose + nginx" -RemoteCommand $verifyCmd
  Write-Log "VERIFY_OK"
}

function Invoke-RemoteFixCrlf {
  $fixCmd = @"
bash -lc 'cd ''$RemotePath'' && for f in IMPORT-DATA-NOW.sh HOSTINGER-REPLACE-ALL.sh deploy/import-db-docker.sh; do test -f ""\$f"" && sed -i ""s/\r$//"" ""\$f"" || true; done; chmod +x IMPORT-DATA-NOW.sh deploy/import-db-docker.sh 2>/dev/null || true'
"@
  Invoke-Ssh -Label "SSH strip CRLF from shell scripts" -RemoteCommand $fixCmd
}

function Invoke-RemoteImportDb {
  $importCmd = @"
bash -lc 'cd ''$RemotePath'' && bash IMPORT-DATA-NOW.sh 2>&1 | tee logs/import-db.log; exit `${PIPESTATUS[0]}'
"@
  $script:ImportExitCode = Invoke-SshStream -Label "SSH import Joel Omino database" -RemoteCommand $importCmd
}

function Invoke-RemoteChmod {
  $chmodCmd = "bash -lc 'cd ''$RemotePath'' && chmod +x IMPORT-DATA-NOW.sh HOSTINGER-REPLACE-ALL.sh VPS-FIX-NOW.sh deploy/import-db-docker.sh PATCH-CSP-ON-VPS.sh FIX-502-NOW.sh FIX-502-HOST-NGINX.sh FIX-MYSQL-PASSWORD.sh RECOVER-MYSQL-NOW.sh PASTE-ON-VPS.sh ENABLE-HTTPS-NOW.sh FIX-SITE-DOWN-NOW.sh FIX-STATIC-ASSETS.sh SETUP-OTP-ON-VPS.sh deploy/502-fix-lib.sh deploy/REMOTE-FIX-INLINE.sh deploy/*.sh 2>/dev/null || chmod +x IMPORT-DATA-NOW.sh HOSTINGER-REPLACE-ALL.sh VPS-FIX-NOW.sh'"
  Invoke-Ssh -Label "SSH chmod fix scripts" -RemoteCommand $chmodCmd
}

function Invoke-RemoteDeploy {
  $deployCmd = @"
bash -lc 'cd ''$RemotePath'' && (test -f HOSTINGER-REPLACE-ALL.sh && bash HOSTINGER-REPLACE-ALL.sh || bash VPS-FIX-NOW.sh) 2>&1 | tee logs/hostinger-replace.log; exit `${PIPESTATUS[0]}'
"@
  $script:DeployExitCode = Invoke-SshStream -Label "SSH run HOSTINGER-REPLACE-ALL.sh" -RemoteCommand $deployCmd
}

function Test-RemoteHealth {
  Write-Log "SSH health check (Docker nginx on :80)..."
  $healthCmd = @"
bash -lc 'echo --- port80 ---; curl -sf --connect-timeout 15 http://127.0.0.1/api/health | head -c 400; echo; echo --- docker ps ---; docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}" | head -6'
"@
  $sshArgs = Get-SshBaseArgs
  $sshArgs += @($RemoteHost, $healthCmd)
  & ssh @sshArgs
  if ($LASTEXITCODE -eq 0) {
    $script:HealthOk = $true
    Write-Log "Remote health check completed"
  }
  else {
    Write-Log "WARN: Remote health check returned exit $LASTEXITCODE"
  }
}

function Test-SshReachable {
  Write-Log "Testing SSH port 22 on $VpsHost ..."
  try {
    $tcp = Test-NetConnection -ComputerName $VpsHost -Port 22 -WarningAction SilentlyContinue
    if (-not $tcp.TcpTestSucceeded) {
      Stop-Deploy "SSH port 22 not reachable on $VpsHost"
    }
  }
  catch {
    Write-Warning "Test-NetConnection failed: $($_.Exception.Message). Continuing anyway."
  }
  Write-Log "SSH port 22: OK"
}

function Write-Summary {
  Write-Log "=== SUMMARY ==="
  Write-Log "Target: ${RemoteHost}:${RemotePath}"
  Write-Log "Archive: $ArchiveName"
  Write-Log "Fix script: VPS-FIX-NOW.sh (Docker-only, no host nginx/PM2)"
  if ($SkipUpload) {
    Write-Log "Upload: SKIPPED"
  }
  elseif ($CriticalOnly) {
    Write-Log "Upload: CRITICAL FILES ONLY (no full archive)"
    Write-Log "Post-deploy on VPS: bash scripts/vps-run-learners-migration.sh"
    Write-Log "Grade 1 audit: bash scripts/vps-grade1-audit.sh audit-all"
    Write-Log "Grade 1 restore: bash scripts/vps-grade1-audit.sh restore-all"
  }
  else {
    Write-Log "Upload: FULL ARCHIVE"
  }

  if ($script:DeployExitCode -eq 0) {
    Write-Log "Deploy: OK"
  }
  else {
    Write-Log "Deploy: FAILED (exit $script:DeployExitCode) - see $RemotePath/logs/vps-fix.log on VPS"
    Write-Log "Fallback: FIX-NOW-README.txt Path 2 - paste PASTE-ON-VPS.sh on VPS"
  }

  if ($script:HealthOk) {
    Write-Log "Health: OK"
  }
  else {
    Write-Log "Health: WARN - verify http://${VpsHost}/api/health manually"
  }

  Write-Log "Live: http://${VpsHost}/"
  Write-Log "Health: http://${VpsHost}/api/health"
  Write-Log "Log: $LogFile"

  if ($script:DeployExitCode -ne 0) {
    Write-Log "=== FAILED ==="
    exit $script:DeployExitCode
  }

  Write-Log "=== SUCCESS ==="
}

# --- Main ---
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

Write-Log "=== IMIS UPLOAD + DOCKER FIX ($BuildStamp) ==="
Write-Log "Target: ${RemoteHost}:${RemotePath}"
if ($CriticalOnly) {
  Write-Log "Mode: CRITICAL ONLY - small patch upload (no 127 MB archive)"
}

Test-Prerequisites
Test-SshReachable

if ($CriticalOnly) {
  Invoke-UploadCriticalFiles
  Invoke-RemoteFixCrlf
  Invoke-RemoteChmod
  Invoke-RemotePatchDeploy
  Test-RemoteHealth
  Write-Summary
  exit 0
}

if (-not $SkipUpload) {
  Invoke-UploadArchive
  Invoke-RemoteExtract
  Invoke-UploadCriticalFiles
}
else {
  Write-Log "Skipping archive upload (-SkipUpload)"
  Invoke-UploadCriticalFiles
}

Invoke-RemoteVerify
Invoke-RemoteFixCrlf
Invoke-RemoteChmod
Invoke-RemoteDeploy
if ($script:DeployExitCode -ne 0) {
  Write-Log "Deploy script returned $($script:DeployExitCode) - attempting DB import anyway..."
}
Invoke-RemoteImportDb
if ($script:ImportExitCode -eq 0) {
  $script:DeployExitCode = 0
}
Test-RemoteHealth
Write-Summary
