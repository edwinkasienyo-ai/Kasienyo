@echo off



cd /d "%~dp0"



echo Merit list fix — SINGLE ARCHIVE deploy (no SSH ControlMaster).

echo Two password prompts max: one scp + one ssh.

echo.



powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0RUN-DEPLOY-MERIT-FIX-ONCE.ps1" %*



pause

