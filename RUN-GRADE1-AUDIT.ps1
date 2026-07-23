#Requires -Version 5.1
<#
.SYNOPSIS
  Grade 1 marks audit/restore for Joel Omino — always runs from project root.

.EXAMPLE
  .\RUN-GRADE1-AUDIT.ps1 audit-all
  .\RUN-GRADE1-AUDIT.ps1 restore-all
  .\RUN-GRADE1-AUDIT.ps1 audit 123
  .\RUN-GRADE1-AUDIT.ps1 restore 123
#>
param(
  [Parameter(Mandatory = $true, Position = 0)]
  [ValidateSet("audit", "restore", "audit-all", "restore-all")]
  [string]$Action,

  [Parameter(Position = 1)]
  [int]$BatchId = 0
)

$ProjectRoot = $PSScriptRoot
Set-Location $ProjectRoot

$scriptPath = Join-Path $ProjectRoot "scripts\audit-reconcile-grade1-joel-omino.js"
if (-not (Test-Path $scriptPath)) {
  Write-Error "Script not found: $scriptPath"
  exit 1
}

$args = @($Action)
if ($BatchId -gt 0) { $args += $BatchId }

Write-Host "Running from: $ProjectRoot"
Write-Host "Command: node scripts/audit-reconcile-grade1-joel-omino.js $($args -join ' ')"
& node $scriptPath @args
exit $LASTEXITCODE
