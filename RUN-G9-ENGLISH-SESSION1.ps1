param([string]$IdentityFile = "")
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
foreach ($c in @((Join-Path $env:USERPROFILE ".ssh\id_ed25519_imis"), (Join-Path $env:USERPROFILE ".ssh\id_ed25519"))) {
  if (Test-Path $c) { $IdentityFile = $c; break }
}
$SshOpts = @("-o", "ConnectTimeout=60", "-o", "StrictHostKeyChecking=accept-new")
if ($IdentityFile) { $SshOpts = @("-i", $IdentityFile) + $SshOpts + @("-o", "BatchMode=yes") }
$files = @(
  "scripts/import-g9-composite-session.js",
  "scripts/data/g9-english-session1-voy.json",
  "scripts/data/g9-english-orange-from-wave11.json",
  "scripts/data/g9-english-violet-from-wave11.json",
  "scripts/data/g9-english-yellow-from-wave11.json",
  "scripts/fix-frank-violet-english-batch56.js",
  "scripts/vps-run-g9-english-session1.sh"
)
foreach ($rel in $files) {
  scp @SshOpts (Join-Path $Root $rel) "${Remote}:/var/www/imis/$($rel -replace '\\','/')"
}
ssh @SshOpts $Remote "cd /var/www/imis; sed -i 's/\r$//' scripts/vps-run-g9-english-session1.sh; bash scripts/vps-run-g9-english-session1.sh"
