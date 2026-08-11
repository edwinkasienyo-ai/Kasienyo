@echo off
REM Run from anywhere — always uses the project folder where this file lives.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0RUN-G9-ALL-PHOTO-SESSIONS.ps1" %*
if errorlevel 1 exit /b 1
