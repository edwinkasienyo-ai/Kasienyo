@echo off
cd /d "%~dp0"
echo Running AA data audit from: %CD%
node scripts\aa-full-module-data-audit.js %*
exit /b %ERRORLEVEL%
