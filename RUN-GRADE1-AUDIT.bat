@echo off

REM LOCAL ONLY — production audit must run on VPS after upload.

REM Local counts are often all zeros: .env points at 127.0.0.1 dev DB, not Joel Omino production.

REM 1) Double-click RUN-SCP-GRADE1-AUDIT-ONLY.bat (upload + sync into Docker)

REM 2) On VPS: cd /var/www/imis && bash scripts/vps-grade1-audit.sh audit-all

cd /d "%~dp0"

if "%~1"=="" (

  echo Usage:

  echo   RUN-GRADE1-AUDIT.bat audit-all

  echo   RUN-GRADE1-AUDIT.bat restore-all

  echo   RUN-GRADE1-AUDIT.bat audit BATCH_ID

  echo   RUN-GRADE1-AUDIT.bat restore BATCH_ID

  echo.

  echo NOTE: This runs against your LOCAL database only.

  echo For Joel Omino production data, upload first then run on VPS.

  exit /b 1

)

node scripts\audit-reconcile-grade1-joel-omino.js %*

exit /b %ERRORLEVEL%

