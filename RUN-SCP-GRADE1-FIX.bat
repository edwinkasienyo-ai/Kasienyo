@echo off
setlocal
cd /d "%~dp0"
set VPS=root@46.202.135.220
set REMOTE=/var/www/imis

echo Uploading Grade 1 + exam workflow fix files to %VPS%:%REMOTE%
echo For audit-only (faster): use RUN-SCP-GRADE1-AUDIT-ONLY.bat instead.
echo You may be prompted for the VPS root password.
echo.

ssh -o StrictHostKeyChecking=accept-new %VPS% "mkdir -p %REMOTE%/scripts %REMOTE%/src/services %REMOTE%/src/utils %REMOTE%/routes %REMOTE%/sql/migrations"

scp -o StrictHostKeyChecking=accept-new scripts\audit-reconcile-grade1-joel-omino.js scripts\audit-grade1-marks-joel-omino.js scripts\vps-grade1-audit.sh scripts\vps-run-learners-migration.sh %VPS%:%REMOTE%/scripts/
scp -o StrictHostKeyChecking=accept-new src\services\examWorkflowPipelineService.js src\services\institutionMeritReportService.js %VPS%:%REMOTE%/src/services/
scp -o StrictHostKeyChecking=accept-new src\utils\gradeLabels.js %VPS%:%REMOTE%/src/utils/
scp -o StrictHostKeyChecking=accept-new routes\exam-workflow-pipeline.js %VPS%:%REMOTE%/routes/
scp -o StrictHostKeyChecking=accept-new sql\migrations\023_learners_exam_workflow_indexes.sql %VPS%:%REMOTE%/sql/migrations/

echo.
echo Syncing audit scripts into imis_app (no rebuild required for audit) ...
ssh -o StrictHostKeyChecking=accept-new %VPS% "cd %REMOTE% && sed -i 's/\r$//' scripts/vps-grade1-audit.sh && chmod +x scripts/vps-grade1-audit.sh && bash scripts/vps-grade1-audit.sh sync-only"

echo.
echo Rebuilding app container on VPS (exam workflow UI/API) ...
ssh -o StrictHostKeyChecking=accept-new %VPS% "cd %REMOTE% && bash scripts/sync-public-into-docker-on-vps.sh 2>/dev/null || true && docker compose -f docker-compose.prod.yml build app && docker compose -f docker-compose.prod.yml up -d app nginx && sleep 6 && curl -sf http://127.0.0.1/api/health | head -c 200"

echo.
echo Done. On VPS run:
echo   cd /var/www/imis
echo   bash scripts/vps-grade1-audit.sh audit-all
echo   bash scripts/vps-grade1-audit.sh restore-all
pause
