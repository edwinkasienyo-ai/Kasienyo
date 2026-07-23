@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0RUN-DEPLOY-MODERATION-MERIT-SYNC-FIX.ps1"
pause
