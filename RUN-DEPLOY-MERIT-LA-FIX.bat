@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0RUN-DEPLOY-MERIT-LA-FIX.ps1"
pause
