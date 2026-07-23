@echo off
cd /d "%~dp0"
echo Upload regenerate-merit scripts to VPS (plain scp — password per step).
echo.
set VPS=root@46.202.135.220
set R=/var/www/imis

scp scripts/vps-grade1-audit.sh scripts/regenerate-merit-from-moderation.js scripts/audit-reconcile-grade1-joel-omino.js %VPS%:%R%/scripts/
scp src/services/examWorkflowPipelineService.js %VPS%:%R%/src/services/
scp src/utils/gradeLabels.js %VPS%:%R%/src/utils/

ssh %VPS% "cd %R% && sed -i 's/\r$//' scripts/vps-grade1-audit.sh && chmod +x scripts/vps-grade1-audit.sh && bash scripts/vps-grade1-audit.sh sync-only"

echo.
echo On VPS run:
echo   cd /var/www/imis
echo   bash scripts/vps-grade1-audit.sh regenerate-merit 23
echo   bash scripts/vps-grade1-audit.sh audit 23
pause
