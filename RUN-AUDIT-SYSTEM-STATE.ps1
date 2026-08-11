param([string]$IdentityFile = "")
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
function Resolve-ImisIdentityFile {
  param([string]$Explicit = "")
  if ($Explicit -and (Test-Path $Explicit)) { return $Explicit }
  foreach ($c in @((Join-Path $env:USERPROFILE ".ssh\id_ed25519_imis"), (Join-Path $env:USERPROFILE ".ssh\id_ed25519"))) {
    if (Test-Path $c) { return $c }
  }
  return ""
}
$IdentityFile = Resolve-ImisIdentityFile -Explicit $IdentityFile
$SshOpts = @("-o", "ConnectTimeout=60", "-o", "StrictHostKeyChecking=accept-new")
if ($IdentityFile) { $SshOpts = @("-i", $IdentityFile) + $SshOpts + @("-o", "BatchMode=yes") }
scp @SshOpts (Join-Path $Root "scripts\audit-system-state.js") "${Remote}:/var/www/imis/scripts/"
ssh @SshOpts $Remote "docker cp /var/www/imis/scripts/audit-system-state.js imis_app:/app/scripts/; docker cp /var/www/imis/scripts/fix-wanyama-staff-login.js imis_app:/app/scripts/; docker exec imis_app node /app/scripts/fix-wanyama-staff-login.js; docker exec imis_app node /app/scripts/audit-system-state.js"
