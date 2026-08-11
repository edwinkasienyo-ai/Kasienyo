param([string]$IdentityFile = "")
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
foreach ($c in @((Join-Path $env:USERPROFILE ".ssh\id_ed25519_imis"), (Join-Path $env:USERPROFILE ".ssh\id_ed25519"))) {
  if (Test-Path $c) { $IdentityFile = $c; break }
}
$SshOpts = @("-o", "ConnectTimeout=60", "-o", "StrictHostKeyChecking=accept-new")
if ($IdentityFile) { $SshOpts = @("-i", $IdentityFile) + $SshOpts + @("-o", "BatchMode=yes") }
$files = @(
  "scripts/query-g9-orange-names.js",
  "scripts/import-g9-composite-session.js",
  "scripts/data/g9-photo-name-aliases.json",
  "scripts/data/g9-english-session1-voy.json",
  "scripts/data/g9-kiswahili-session1-voy.json",
  "scripts/data/g9-integrated-science-session1-voy.json",
  "scripts/fix-g9-remaining-unmatched-batch56.js"
)
foreach ($rel in $files) { scp @SshOpts (Join-Path $Root $rel) "${Remote}:/var/www/imis/$($rel -replace '\\','/')" }
$cmd = @(
  "docker cp /var/www/imis/scripts/query-g9-orange-names.js imis_app:/app/scripts/query-g9-orange-names.js",
  "docker cp /var/www/imis/scripts/data/g9-photo-name-aliases.json imis_app:/app/scripts/data/g9-photo-name-aliases.json",
  "docker cp /var/www/imis/scripts/fix-g9-remaining-unmatched-batch56.js imis_app:/app/scripts/fix-g9-remaining-unmatched-batch56.js",
  "docker cp /var/www/imis/scripts/data/g9-english-session1-voy.json imis_app:/app/scripts/data/g9-english-session1-voy.json",
  "docker cp /var/www/imis/scripts/data/g9-kiswahili-session1-voy.json imis_app:/app/scripts/data/g9-kiswahili-session1-voy.json",
  "docker cp /var/www/imis/scripts/data/g9-integrated-science-session1-voy.json imis_app:/app/scripts/data/g9-integrated-science-session1-voy.json",
  "docker cp /var/www/imis/scripts/import-g9-composite-session.js imis_app:/app/scripts/import-g9-composite-session.js",
  "docker exec imis_app node /app/scripts/query-g9-orange-names.js",
  "docker exec imis_app node /app/scripts/import-g9-composite-session.js --data=scripts/data/g9-english-session1-voy.json",
  "docker exec imis_app node /app/scripts/import-g9-composite-session.js --data=scripts/data/g9-kiswahili-session1-voy.json",
  "docker exec imis_app node /app/scripts/import-g9-composite-session.js --data=scripts/data/g9-integrated-science-session1-voy.json",
  "docker exec imis_app node /app/scripts/fix-g9-remaining-unmatched-batch56.js",
  "docker exec imis_app node /app/scripts/report-g9-unmatched-batch56.js"
) -join "; "
ssh @SshOpts $Remote $cmd
