@echo off
cd /d "%~dp0"
echo Deploying rev626-username-uppercase to VPS...
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0RUN-DEPLOY-V626-username-uppercase.ps1"
exit /b %ERRORLEVEL%
