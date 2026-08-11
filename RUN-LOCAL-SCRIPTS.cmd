@echo off
cd /d "%~dp0"
echo IMIS local scripts — running from:
echo   %CD%
echo.
echo [1/3] Migration...
node scripts/migrate-platform-codes-v624.js
if errorlevel 1 goto fail
echo.
echo [2/3] Ensure SSD user 952252...
node scripts/ensure-ssd-952252.js
if errorlevel 1 goto fail
echo.
echo [3/3] Login tests...
node scripts/test-credential-login.js
if errorlevel 1 goto fail
echo.
echo All local checks completed.
pause
exit /b 0

:fail
echo.
echo A step failed. Fix the error above, then rerun this file.
pause
exit /b 1
