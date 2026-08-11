param([string]$IdentityFile = "")
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
if (-not $IdentityFile) {
  foreach ($c in @(
    (Join-Path $env:USERPROFILE ".ssh\id_ed25519_imis"),
    (Join-Path $env:USERPROFILE ".ssh\id_ed25519")
  )) { if (Test-Path $c) { $IdentityFile = $c; break } }
}
$SshOpts = @("-o", "ServerAliveInterval=15", "-o", "ConnectTimeout=30", "-o", "StrictHostKeyChecking=accept-new")
if ($IdentityFile) { $SshOpts = @("-i", $IdentityFile) + $SshOpts + @("-o", "BatchMode=yes") }

$local = Join-Path $Root "scripts\audit-g9-top10-batch56.js"
scp @SshOpts $local "${Remote}:/var/www/imis/scripts/audit-g9-top10-batch56.js"
scp @SshOpts (Join-Path $Root "scripts\fix-g9-composite-from-photo-batch56.js") "${Remote}:/var/www/imis/scripts/fix-g9-composite-from-photo-batch56.js"
scp @SshOpts (Join-Path $Root "scripts\fix-ob-ralph-english-batch56.js") "${Remote}:/var/www/imis/scripts/fix-ob-ralph-english-batch56.js"
ssh @SshOpts $Remote "docker cp /var/www/imis/scripts/fix-ob-ralph-english-batch56.js imis_app:/app/scripts/ && docker exec imis_app node /app/scripts/fix-ob-ralph-english-batch56.js"
