# Deploy auto-repair, crons, phase3, kuma notifications
$key = Join-Path $env:USERPROFILE ".ssh\id_ed25519_imis"
$root = Split-Path $PSScriptRoot -Parent
$vpsHost = "root@46.202.135.220"
$remote = "/var/www/imis"

$files = @(
  "scripts\auto-repair-vps.sh",
  "scripts\install-vps-crons.sh",
  "scripts\phase3-run-load-test.sh",
  "scripts\kuma-attach-notifications.sh",
  "scripts\apply-scaling-phases-2-4-prep.sh",
  "scripts\onboard-school.sh",
  "scripts\kuma-query-db.sh",
  "deploy\artillery-pilot.yml"
)

foreach ($f in $files) {
  $local = Join-Path $root $f
  $dest = "$remote/" + ($f -replace '\\','/')
  $destDir = Split-Path $dest -Parent
  Write-Host "Upload $f ..."
  & ssh -i $key $vpsHost "mkdir -p $destDir"
  & scp -i $key $local "${vpsHost}:$dest"
}

$remoteCmd = 'perl -pi -e "s/\r\n/\n/g" /var/www/imis/scripts/auto-repair-vps.sh /var/www/imis/scripts/install-vps-crons.sh /var/www/imis/scripts/phase3-run-load-test.sh /var/www/imis/scripts/kuma-attach-notifications.sh /var/www/imis/scripts/apply-scaling-phases-2-4-prep.sh /var/www/imis/scripts/onboard-school.sh /var/www/imis/scripts/kuma-query-db.sh; chmod +x /var/www/imis/scripts/auto-repair-vps.sh /var/www/imis/scripts/install-vps-crons.sh /var/www/imis/scripts/phase3-run-load-test.sh /var/www/imis/scripts/kuma-attach-notifications.sh /var/www/imis/scripts/apply-scaling-phases-2-4-prep.sh /var/www/imis/scripts/onboard-school.sh /var/www/imis/scripts/kuma-query-db.sh; bash /var/www/imis/scripts/install-vps-crons.sh; bash /var/www/imis/scripts/auto-repair-vps.sh; bash /var/www/imis/scripts/kuma-query-db.sh; bash /var/www/imis/scripts/kuma-attach-notifications.sh; bash /var/www/imis/scripts/phase3-run-load-test.sh'

& ssh -i $key $vpsHost $remoteCmd
