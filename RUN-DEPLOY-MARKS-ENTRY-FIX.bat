@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0RUN-DEPLOY-MARKS-ENTRY-FIX.ps1"
pause
