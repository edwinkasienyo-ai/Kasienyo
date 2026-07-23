# Emergency 502 recovery — uploads PASTE-FIX-502-NOW.txt and runs it on VPS
# Usage: .\scripts\hotfix-502-recover-vps.ps1

$VpsHost = "46.202.135.220"
$RemoteBase = "/var/www/imis"
$Root = Split-Path $PSScriptRoot -Parent

scp -o StrictHostKeyChecking=accept-new `
  (Join-Path $Root "PASTE-FIX-502-NOW.txt") `
  "root@${VpsHost}:${RemoteBase}/PASTE-FIX-502-NOW.txt"

ssh -o StrictHostKeyChecking=accept-new "root@${VpsHost}" "cd ${RemoteBase} && bash PASTE-FIX-502-NOW.txt"
