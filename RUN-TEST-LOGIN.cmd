@echo off
cd /d "%~dp0"
echo Testing credential login from: %CD%
node scripts/test-credential-login.js
if errorlevel 1 pause
exit /b %errorlevel%
