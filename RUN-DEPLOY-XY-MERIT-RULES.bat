@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0RUN-DEPLOY-XY-MERIT-RULES.ps1"
pause
