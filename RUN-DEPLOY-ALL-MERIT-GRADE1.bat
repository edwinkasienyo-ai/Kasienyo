@echo off

cd /d "%~dp0"

echo Combined merit fix + Grade 1 audit — single password via SSH ControlMaster.
echo If multiplex fails, run RUN-DEPLOY-MERIT-FIX-SIMPLE.bat and RUN-SCP-GRADE1-AUDIT-ONLY.ps1 separately.

echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0RUN-DEPLOY-ALL-MERIT-GRADE1.ps1" %*

pause

