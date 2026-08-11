# PowerShell pre-commit guard (Windows)
$ErrorActionPreference = "Stop"
node scripts/check-module-size.js
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
node scripts/check-eager-payload.js
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
exit 0
