@echo off

cd /d "%~dp0"

echo Grade 1 audit upload — single password via SSH ControlMaster (~200 KB upload).
echo If multiplex fails, use RUN-DEPLOY-MERIT-FIX-SIMPLE.bat as reference for no-multiplex scp.

echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0RUN-SCP-GRADE1-AUDIT-ONLY.ps1" %*

pause

