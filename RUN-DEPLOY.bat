@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0UPLOAD-AND-DEPLOY.ps1" -UseNativeSsh %*
pause
