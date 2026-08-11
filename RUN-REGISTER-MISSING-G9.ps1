param([string]$IdentityFile = "")
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
foreach ($c in @((Join-Path $env:USERPROFILE ".ssh\id_ed25519_imis"), (Join-Path $env:USERPROFILE ".ssh\id_ed25519"))) {
  if (Test-Path $c) { $IdentityFile = $c; break }
}
$SshOpts = @("-o", "ConnectTimeout=60", "-o", "StrictHostKeyChecking=accept-new")
if ($IdentityFile) { $SshOpts = @("-i", $IdentityFile) + $SshOpts + @("-o", "BatchMode=yes") }
foreach ($rel in @(
  "scripts/register-g9-missing-photo-learners-batch56.js",
  "scripts/fix-allan-arthur-intsci-batch56.js",
  "scripts/data/g9-photo-name-aliases.json",
  "scripts/import-g9-composite-session.js"
)) {
  scp @SshOpts (Join-Path $Root $rel) "${Remote}:/var/www/imis/$($rel -replace '\\','/')"
}
$cmd = @(
  "docker cp /var/www/imis/scripts/register-g9-missing-photo-learners-batch56.js imis_app:/app/scripts/register-g9-missing-photo-learners-batch56.js",
  "docker cp /var/www/imis/scripts/fix-allan-arthur-intsci-batch56.js imis_app:/app/scripts/fix-allan-arthur-intsci-batch56.js",
  "docker cp /var/www/imis/scripts/data/g9-photo-name-aliases.json imis_app:/app/scripts/data/g9-photo-name-aliases.json",
  "docker cp /var/www/imis/scripts/import-g9-composite-session.js imis_app:/app/scripts/import-g9-composite-session.js",
  "docker exec imis_app node /app/scripts/fix-allan-arthur-intsci-batch56.js",
  "docker exec imis_app node /app/scripts/register-g9-missing-photo-learners-batch56.js",
  "docker exec imis_app node /app/scripts/import-g9-composite-session.js --data=scripts/data/g9-english-session1-voy.json",
  "docker exec imis_app node /app/scripts/import-g9-composite-session.js --data=scripts/data/g9-kiswahili-session1-voy.json",
  "docker exec imis_app node /app/scripts/report-g9-unmatched-batch56.js"
) -join "; "
ssh @SshOpts $Remote $cmd
