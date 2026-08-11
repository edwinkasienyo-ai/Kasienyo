@echo off
cd /d "%~dp0"
echo Running IMIS username uppercase migration...
echo.
echo PowerShell users: run  .\RUN-MIGRATE-USERNAME-UPPERCASE.ps1
echo Or from this folder:  .\RUN-MIGRATE-USERNAME-UPPERCASE.cmd
echo.
node scripts/migrate-usernames-uppercase.js
if errorlevel 1 pause & exit /b 1
echo.
echo Migration complete.
pause
