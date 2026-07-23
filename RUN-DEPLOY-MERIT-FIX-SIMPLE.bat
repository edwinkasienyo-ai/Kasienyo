@echo off

cd /d "%~dp0"

echo Merit list fix — NO SSH multiplex fallback.
echo You will be prompted for the VPS password on each ssh/scp step.
echo Set up ssh-key auth to avoid repeated prompts.
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0RUN-DEPLOY-MERIT-FIX-SIMPLE.ps1" %*

pause
