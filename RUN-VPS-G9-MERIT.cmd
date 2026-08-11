@echo off
REM Rebuild G9 merit on VPS only (no full re-import).
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$r='root@46.202.135.220'; $k=Join-Path $env:USERPROFILE '.ssh\id_ed25519_imis'; $o=@('-o','ConnectTimeout=60'); if(Test-Path $k){$o=@('-i',$k)+$o}; ssh @o $r 'bash /var/www/imis/scripts/vps-imis-run.sh scripts/report-g9-comprehensive-merit-table.js --rebuild'"
