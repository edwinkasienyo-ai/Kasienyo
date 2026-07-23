#Requires -Version 5.1
<#
.SYNOPSIS
  OpenSSH ControlMaster helpers - authenticate to the IMIS VPS once per session.

.DESCRIPTION
  Windows OpenSSH does not expand %r@%h:%p in ControlPath. This module uses a fixed
  socket path under %USERPROFILE%\.ssh\imis-deploy-control.sock.

  First ssh opens a foreground master (one password prompt). Later ssh/scp calls reuse it via:
  -o ControlMaster=no -o ControlPath=<fixed-socket-path>
#>
Set-StrictMode -Version Latest

$script:ImisControlPath = $null
$script:ImisRemoteHost = $null
$script:ImisSshBaseArgs = $null
$script:ImisMasterOpened = $false
$script:ImisControlMasterBroken = $false

function Test-ImisControlMasterFailure {
  param(
    [object]$Output,
    [int]$ExitCode = 0
  )

  $text = ($Output | Out-String)
  if ($ExitCode -ne 0) {
    return $true
  }
  return $text -match 'getsockname failed|Not a socket|ControlMaster'
}

function Get-ImisSshDir {
  $sshDir = Join-Path $env:USERPROFILE ".ssh"
  if (-not (Test-Path $sshDir)) {
    New-Item -ItemType Directory -Path $sshDir -Force | Out-Null
  }
  return $sshDir
}

function Get-ImisControlPath {
  return (Join-Path (Get-ImisSshDir) "imis-deploy-control.sock")
}

function Clear-ImisStaleControlSocket {
  param(
    [string]$RemoteHost
  )

  $path = Get-ImisControlPath

  if ($RemoteHost -and (Test-Path -LiteralPath $path)) {
    # Stale/corrupt ControlPath files make `ssh -O exit` emit stderr that PowerShell
    # treats as a terminating error when $ErrorActionPreference = Stop.
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "SilentlyContinue"
    try {
      & ssh -O exit -o "ControlPath=$path" $RemoteHost 2>&1 | Out-Null
    }
    finally {
      $ErrorActionPreference = $prevEap
    }
  }

  if (Test-Path -LiteralPath $path) {
    Write-Host "Removing stale SSH control socket: $path"
    Remove-Item -LiteralPath $path -Force -ErrorAction SilentlyContinue
  }

  # Legacy path from older scripts (literal percent signs break Windows OpenSSH)
  $legacyPath = Join-Path (Get-ImisSshDir) "imis-%r@%h:%p"
  if (Test-Path -LiteralPath $legacyPath) {
    Write-Host "Removing legacy control path: $legacyPath"
    Remove-Item -LiteralPath $legacyPath -Force -ErrorAction SilentlyContinue
  }
}

function Get-ImisMultiplexArgs {
  param(
    [string]$ControlMaster = "no",
    [int]$PersistSeconds = 300
  )

  $args = @(
    "-o", "StrictHostKeyChecking=accept-new",
    "-o", "ControlMaster=$ControlMaster",
    "-o", "ControlPath=$(Get-ImisControlPath)"
  )

  if ($ControlMaster -eq "yes") {
    $args += @("-o", "ControlPersist=$PersistSeconds")
  }

  return $args
}

function Initialize-ImisSshMultiplex {
  param(
    [string]$RemoteHost = "root@46.202.135.220",
    [int]$PersistSeconds = 300
  )

  if ($script:ImisMasterOpened) {
    return
  }

  $script:ImisRemoteHost = $RemoteHost
  $script:ImisControlPath = Get-ImisControlPath

  Clear-ImisStaleControlSocket -RemoteHost $RemoteHost

  $script:ImisSshBaseArgs = Get-ImisMultiplexArgs -ControlMaster "no" -PersistSeconds $PersistSeconds

  Write-Host "Connecting to $RemoteHost (enter VPS password once)..."
  $masterArgs = Get-ImisMultiplexArgs -ControlMaster "yes" -PersistSeconds $PersistSeconds
  $masterArgs += @($RemoteHost, "echo IMIS multiplex OK")
  $prevEap = $ErrorActionPreference
  $ErrorActionPreference = "SilentlyContinue"
  $masterOutput = $null
  $masterExit = 0
  try {
    $masterOutput = & ssh @masterArgs 2>&1
    $masterExit = $LASTEXITCODE
  }
  finally {
    $ErrorActionPreference = $prevEap
  }
  if (Test-ImisControlMasterFailure -Output $masterOutput -ExitCode $masterExit) {
    $script:ImisControlMasterBroken = $true
    Clear-ImisStaleControlSocket -RemoteHost $RemoteHost
    $script:ImisSshBaseArgs = @("-o", "StrictHostKeyChecking=accept-new")
    $script:ImisMasterOpened = $false
    Write-Host "SSH multiplex unavailable on this PC - using direct ssh/scp (one password prompt per step)."
    return
  }

  $script:ImisMasterOpened = $true
}

function Close-ImisSshMultiplex {
  if (-not $script:ImisMasterOpened) {
    return
  }

  $exitArgs = @(
    "-O", "exit",
    "-o", "ControlPath=$($script:ImisControlPath)"
  )
  if ($script:ImisRemoteHost) {
    $exitArgs += $script:ImisRemoteHost
  }

  $prevEap = $ErrorActionPreference
  $ErrorActionPreference = "SilentlyContinue"
  try {
    & ssh @exitArgs 2>&1 | Out-Null
  }
  finally {
    $ErrorActionPreference = $prevEap
  }
  Clear-ImisStaleControlSocket
  $script:ImisMasterOpened = $false
}

function Invoke-ImisSsh {
  param(
    [Parameter(Mandatory = $true)]
    [string]$RemoteCommand,

    [string]$Label
  )

  if ($Label) {
    Write-Host $Label
  }

  $sshArgs = $script:ImisSshBaseArgs + @($script:ImisRemoteHost, $RemoteCommand)
  & ssh @sshArgs
  if ($LASTEXITCODE -ne 0) {
    throw "SSH failed (exit $LASTEXITCODE)"
  }
}

function Invoke-ImisScp {
  param(
    [Parameter(Mandatory = $true)]
    [string[]]$LocalPaths,

    [Parameter(Mandatory = $true)]
    [string]$RemoteTarget,

    [string]$Label
  )

  if ($Label) {
    Write-Host $Label
  }

  foreach ($localPath in $LocalPaths) {
    if (-not (Test-Path $localPath)) {
      throw "Local file not found: $localPath"
    }
  }

  $scpArgs = $script:ImisSshBaseArgs + $LocalPaths + @("${script:ImisRemoteHost}:$RemoteTarget")
  & scp @scpArgs
  if ($LASTEXITCODE -ne 0) {
    throw "SCP failed (exit $LASTEXITCODE)"
  }
}

function Test-ImisNativeSsh {
  foreach ($cmd in @("ssh", "scp", "tar")) {
    if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
      throw "$cmd is required but not found in PATH. Install OpenSSH Client (Windows Settings > Apps > Optional features)."
    }
  }
}

function Get-ImisMeritPatchFileList {
  return @(
    "public/js/imis-merit-list-report.js",
    "public/js/imis-exam-workflow-pipeline.js",
    "public/css/imis-exam-workflow-gold-rev340.css",
    "public/css/imis-merit-list-report.css",
    "public/dashboard.html",
    "public/dashboard.js",
    "src/app.js",
    "routes/exam-workflow-pipeline.js",
    "src/services/examWorkflowPipelineService.js",
    "src/services/institutionMeritReportService.js",
    "src/services/meritReportPdfService.js",
    "public/css/imis-exam-workflow-gold-rev340.css",
    "scripts/sync-public-into-docker-on-vps.sh",
    "scripts/vps-sync-merit-exclude-api-on-vps.sh"
  )
}

function Invoke-ImisMeritArchiveDeploy {
  param(
    [string]$RemoteHost = "root@46.202.135.220",
    [string]$RemotePath = "/var/www/imis",
    [string]$ProjectRoot = (Get-Location).Path
  )

  Test-ImisNativeSsh

  $MeritFiles = Get-ImisMeritPatchFileList
  $ArchiveLocal = Join-Path $env:TEMP "merit-patch.tar.gz"
  $RemoteArchive = "/tmp/merit-patch.tar.gz"
  $SshOpts = @("-o", "StrictHostKeyChecking=accept-new")

  if (Test-Path -LiteralPath $ArchiveLocal) {
    Remove-Item -LiteralPath $ArchiveLocal -Force -ErrorAction SilentlyContinue
  }

  Write-Host "Building merit-patch.tar.gz ..."
  $tarArgs = @("-czf", $ArchiveLocal)
  foreach ($relPath in $MeritFiles) {
    $localPath = Join-Path $ProjectRoot ($relPath -replace "/", [IO.Path]::DirectorySeparatorChar)
    if (-not (Test-Path -LiteralPath $localPath)) {
      throw "Local file not found: $localPath"
    }
    $tarArgs += $relPath
  }

  Push-Location $ProjectRoot
  try {
    & tar @tarArgs
    if ($LASTEXITCODE -ne 0) {
      throw "tar failed (exit $LASTEXITCODE)"
    }
  }
  finally {
    Pop-Location
  }

  $sizeKb = [math]::Round((Get-Item -LiteralPath $ArchiveLocal).Length / 1KB, 1)
  Write-Host "Archive ready: $ArchiveLocal ($sizeKb KB)"
  Write-Host ""
  Write-Host 'Step 1/2 - SCP archive to VPS (one password prompt) ...'
  & scp @SshOpts $ArchiveLocal "${RemoteHost}:$RemoteArchive"
  if ($LASTEXITCODE -ne 0) {
    throw "SCP failed (exit $LASTEXITCODE)"
  }

  Write-Host ""
  Write-Host 'Step 2/2 - SSH extract + sync into Docker (one password prompt) ...'
  $remoteCmd = @(
    'set -e',
    "cd '$RemotePath'",
    "tar -xzf '$RemoteArchive'",
    "rm -f '$RemoteArchive'",
    "sed -i 's/\r`$//' scripts/sync-public-into-docker-on-vps.sh scripts/vps-sync-merit-exclude-api-on-vps.sh",
    'chmod +x scripts/sync-public-into-docker-on-vps.sh scripts/vps-sync-merit-exclude-api-on-vps.sh',
    'bash scripts/vps-sync-merit-exclude-api-on-vps.sh'
  ) -join ' && '
  & ssh @SshOpts $RemoteHost $remoteCmd
  if ($LASTEXITCODE -ne 0) {
    throw "SSH extract/sync failed (exit $LASTEXITCODE)"
  }

  Remove-Item -LiteralPath $ArchiveLocal -Force -ErrorAction SilentlyContinue
  Write-Host ""
  Write-Host "Archive deploy complete. Open www.theimis.com/dashboard.html and press Ctrl+F5."
}

function Invoke-ImisArchiveDeploy {
  <#
    Upload many files with at most 2 password prompts (1 if SSH multiplex works).
    Builds a tar.gz locally, one scp, one ssh extract + your remote commands.
  #>
  param(
    [Parameter(Mandatory = $true)]
    [string[]]$RelativePaths,

    [Parameter(Mandatory = $true)]
    [string]$RemoteScript,

    [string]$RemoteHost = "root@46.202.135.220",
    [string]$RemotePath = "/var/www/imis",
    [string]$ProjectRoot = (Get-Location).Path,
    [string]$ArchiveName = "imis-patch",
    [switch]$TryMultiplex
  )

  Test-ImisNativeSsh

  $ArchiveLocal = Join-Path $env:TEMP "$ArchiveName.tar.gz"
  $RemoteArchive = "/tmp/$ArchiveName.tar.gz"
  $useMux = $false

  if ($TryMultiplex) {
    try {
      Initialize-ImisSshMultiplex -RemoteHost $RemoteHost
      if (-not $script:ImisControlMasterBroken) {
        $useMux = $true
        Write-Host "SSH multiplex active - password once for upload + sync." -ForegroundColor DarkGray
      }
    }
    catch {
      Write-Host "SSH multiplex unavailable - using 2-step upload (scp + ssh)." -ForegroundColor DarkYellow
    }
  }

  $SshOpts = if ($useMux) { $script:ImisSshBaseArgs } else { @("-o", "StrictHostKeyChecking=accept-new") }

  if (Test-Path -LiteralPath $ArchiveLocal) {
    Remove-Item -LiteralPath $ArchiveLocal -Force -ErrorAction SilentlyContinue
  }

  Write-Host "Building $ArchiveName.tar.gz ($($RelativePaths.Count) files) ..."
  $tarArgs = @("-czf", $ArchiveLocal)
  foreach ($relPath in $RelativePaths) {
    $localPath = Join-Path $ProjectRoot ($relPath -replace "/", [IO.Path]::DirectorySeparatorChar)
    if (-not (Test-Path -LiteralPath $localPath)) {
      throw "Local file not found: $localPath"
    }
    $tarArgs += $relPath
  }

  Push-Location $ProjectRoot
  try {
    & tar @tarArgs
    if ($LASTEXITCODE -ne 0) {
      throw "tar failed (exit $LASTEXITCODE)"
    }
  }
  finally {
    Pop-Location
  }

  $sizeKb = [math]::Round((Get-Item -LiteralPath $ArchiveLocal).Length / 1KB, 1)
  Write-Host "Archive ready ($sizeKb KB)"
  Write-Host ""

  $remoteCmd = @(
    "set -e",
    "cd '$RemotePath'",
    "tar -xzf '$RemoteArchive'",
    "rm -f '$RemoteArchive'",
    $RemoteScript
  ) -join " && "

  if ($useMux) {
    Write-Host "Uploading archive (multiplex - no extra password) ..."
    Invoke-ImisScp -LocalPaths @($ArchiveLocal) -RemoteTarget $RemoteArchive
    Write-Host "Extract + sync on VPS ..."
    Invoke-ImisSsh -RemoteCommand $remoteCmd
  }
  else {
    Write-Host "Step 1/2 - upload archive (enter VPS password if prompted) ..."
    & scp @SshOpts $ArchiveLocal "${RemoteHost}:$RemoteArchive"
    if ($LASTEXITCODE -ne 0) {
      throw "SCP failed (exit $LASTEXITCODE)"
    }
    Write-Host ""
    Write-Host "Step 2/2 - extract + sync on VPS (password again if not cached) ..."
    & ssh @SshOpts $RemoteHost $remoteCmd
    if ($LASTEXITCODE -ne 0) {
      throw "SSH failed (exit $LASTEXITCODE)"
    }
  }

  Remove-Item -LiteralPath $ArchiveLocal -Force -ErrorAction SilentlyContinue
}
