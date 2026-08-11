@echo off
cd /d "%~dp0"
set PORT=5081
echo Running enterprise dashboard API test from:
cd
node scripts\test-enterprise-dashboard-auth.js
pause
