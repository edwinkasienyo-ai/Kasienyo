@echo off
cd /d "%~dp0"
echo THE-IMIS Enterprise Hardening — upload + optional VPS run
echo.
echo Step 1: Upload critical files to VPS...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0UPLOAD-AND-DEPLOY.ps1" -UseNativeSsh -CriticalOnly %*
if errorlevel 1 (
  echo Upload failed — fix SSH/auth and retry.
  pause
  exit /b 1
)
echo.
echo Step 2: Run hardening on VPS (SSH required)...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0RUN-ENTERPRISE-HARDENING-VPS.ps1" %*
pause
