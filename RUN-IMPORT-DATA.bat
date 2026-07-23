@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0IMPORT-DATA-ONLY.ps1" %*
pause
