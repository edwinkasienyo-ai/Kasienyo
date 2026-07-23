@echo off
cd /d "%~dp0"
echo IMIS lightweight patch deploy — uploads changed files only (~5 MB), no full archive.
echo Use this when the 127 MB upload fails with "Connection reset" or "Broken pipe".
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0UPLOAD-AND-DEPLOY.ps1" -UseNativeSsh -CriticalOnly %*
pause
