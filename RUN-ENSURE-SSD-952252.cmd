@echo off
cd /d "%~dp0"
echo Ensuring SSD user 952252 from: %CD%
node scripts/ensure-ssd-952252.js
if errorlevel 1 pause
exit /b %errorlevel%
