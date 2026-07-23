#Requires -Version 5.1
param(
  [string]$VpsHost = "46.202.135.220",
  [string]$VpsUser = "root",
  [string]$RemotePath = "/var/www/imis",
  [switch]$SkipRemoteRun
)

$RemoteHost = "${VpsUser}@${VpsHost}"
$sshArgs = @("-o", "StrictHostKeyChecking=accept-new", $RemoteHost)

if ($SkipRemoteRun) {
  Write-Host "Skipping remote hardening (-SkipRemoteRun)."
  exit 0
}

Write-Host "Running enterprise hardening on ${RemoteHost}:${RemotePath} ..."
$cmd = "cd '$RemotePath' && chmod +x deploy/enterprise/*.sh deploy/enterprise-full-backup.sh deploy/backup-cron.sh 2>/dev/null; bash deploy/enterprise/run-all-phases.sh"
& ssh @sshArgs $cmd
exit $LASTEXITCODE
