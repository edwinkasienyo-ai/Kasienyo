param([string]$IdentityFile = "")
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
foreach ($c in @((Join-Path $env:USERPROFILE ".ssh\id_ed25519_imis"), (Join-Path $env:USERPROFILE ".ssh\id_ed25519"))) {
  if (Test-Path $c) { $IdentityFile = $c; break }
}
$SshOpts = @("-o", "ConnectTimeout=60", "-o", "StrictHostKeyChecking=accept-new")
if ($IdentityFile) { $SshOpts = @("-i", $IdentityFile) + $SshOpts + @("-o", "BatchMode=yes") }
scp @SshOpts (Join-Path $Root "scripts\query-frank-odhiambo.js") "${Remote}:/var/www/imis/scripts/"
ssh @SshOpts $Remote "docker cp /var/www/imis/scripts/query-frank-odhiambo.js imis_app:/app/scripts/; docker exec imis_app node /app/scripts/query-frank-odhiambo.js; docker exec imis_app cat /app/scripts/data/g9-english-session-import-report.json | head -c 4000"
