@echo off
cd /d "%~dp0"
echo Running platform migration from: %CD%
node scripts/migrate-platform-codes-v624.js
if errorlevel 1 pause
exit /b %errorlevel%
