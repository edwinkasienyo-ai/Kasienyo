@echo off
REM Grade 1-3 merit fix: cap marks at 100, total-only TOT/Jumla display, DB cleanup
powershell -ExecutionPolicy Bypass -File "%~dp0RUN-FIX-G123-MERIT-TOTAL-ONLY.ps1"
pause
