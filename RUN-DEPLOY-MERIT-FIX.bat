@echo off

cd /d "%~dp0"

echo Merit list fix — tries ControlMaster, auto-falls back to archive deploy.
echo For no-multiplex: double-click RUN-DEPLOY-MERIT-FIX-ONCE.bat

echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0RUN-DEPLOY-MERIT-FIX.ps1" %*

pause

