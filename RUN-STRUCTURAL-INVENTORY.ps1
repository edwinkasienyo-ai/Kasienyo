#Requires -Version 5.1
# Generate full structural inventory for module-separation planning.
# Read-only - does not move, rename, or delete anything.
# Output: reports/STRUCTURAL-INVENTORY-REPORT.txt

$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$Out = Join-Path $Root 'reports\STRUCTURAL-INVENTORY-REPORT.txt'
New-Item -ItemType Directory -Force -Path (Split-Path $Out) | Out-Null

function W([string]$s) { Add-Content -Path $Out -Value $s -Encoding UTF8 }

Remove-Item $Out -Force -ErrorAction SilentlyContinue
W 'IMIS BASIC EDUCATION - STRUCTURAL INVENTORY'
W ('Generated: ' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'))
W ('Root: ' + $Root)
W 'Local dev port - Laragon: 5080'
W ('=' * 80)

W ''
W '## STEP 1 - TOP 100 LARGEST SOURCE FILES'
Get-ChildItem -Recurse -File -Include *.js,*.html,*.css,*.json,*.sql -ErrorAction SilentlyContinue |
  Where-Object { $_.FullName -notmatch '\\node_modules\\' } |
  ForEach-Object { [PSCustomObject]@{ SizeKB=[math]::Round($_.Length/1KB,1); Path=$_.FullName.Substring($Root.Length+1) } } |
  Sort-Object SizeKB -Descending | Select-Object -First 100 |
  ForEach-Object { W ('{0,10} KB  {1}' -f $_.SizeKB, $_.Path) }

W ''
W '## STEP 2 - TOP 50 JS FILES BY LINE COUNT'
Get-ChildItem -Recurse -File -Filter *.js -ErrorAction SilentlyContinue |
  Where-Object { $_.FullName -notmatch '\\node_modules\\' } |
  ForEach-Object { $lines = (Get-Content $_.FullName -ErrorAction SilentlyContinue | Measure-Object -Line).Lines; [PSCustomObject]@{ Lines=$lines; Path=$_.FullName.Substring($Root.Length+1) } } |
  Sort-Object Lines -Descending | Select-Object -First 50 |
  ForEach-Object {
    $flag = if ($_.Lines -gt 2000) { ' *** OVER 2000 LINES ***' } else { '' }
    W ('{0,7}  {1}{2}' -f $_.Lines, $_.Path, $flag)
  }

W ''
W '## STEP 3 - DIRECTORY TREE maxdepth 3'
Get-ChildItem -Path $Root -Directory -Recurse -Depth 2 -ErrorAction SilentlyContinue |
  Where-Object { $_.FullName -notmatch '\\node_modules(\\|$)' } |
  ForEach-Object { W ($_.FullName.Substring($Root.Length+1).Replace('\','/')) }

W ''
W '## STEP 4 - ENTRY POINT AND ROUTING'
W '### src/server.js first 100 lines'
(Get-Content (Join-Path $Root 'src\server.js') -TotalCount 100 -ErrorAction SilentlyContinue) | ForEach-Object { W $_ }
$routeCount = (Get-ChildItem (Join-Path $Root 'routes') -File -ErrorAction SilentlyContinue).Count
W ''
W ('### routes/ - {0} files' -f $routeCount)
Get-ChildItem (Join-Path $Root 'routes') -File -ErrorAction SilentlyContinue | Sort-Object Name | ForEach-Object { W $_.Name }
$jsCount = (Get-ChildItem (Join-Path $Root 'public\js') -File -Recurse -ErrorAction SilentlyContinue).Count
$jsTopCount = (Get-ChildItem (Join-Path $Root 'public\js') -File -ErrorAction SilentlyContinue).Count
W ''
W ('### public/js/ - {0} files total, {1} at top level' -f $jsCount, $jsTopCount)
Get-ChildItem (Join-Path $Root 'public\js') -File -ErrorAction SilentlyContinue | Sort-Object Name | ForEach-Object { W $_.Name }
W ''
W '### Route mounting pattern from src/app.js'
Select-String -Path (Join-Path $Root 'src\app.js') -Pattern 'app\.use\(|require\(.*routes' -ErrorAction SilentlyContinue |
  Select-Object -First 60 | ForEach-Object { W $_.Line.Trim() }

$patterns = @{
  exam = 'exam'
  finance = 'finance|fee'
  comm = 'communication|broadcast|sms'
  attendance = 'attendance'
  hr = 'hr|staff|payroll'
}
W ''
W '## STEP 5 - MODULE BOUNDARIES BY FEATURE'
foreach ($name in $patterns.Keys) {
  $pat = $patterns[$name]
  W ''
  W ('### Feature: {0} pattern {1}' -f $name, $pat)
  $files = Get-ChildItem -Recurse -Filter *.js -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -notmatch '\\node_modules\\' -and (Select-String -Path $_.FullName -Pattern $pat -Quiet -ErrorAction SilentlyContinue) }
  W ('Total matching files: {0}' -f $files.Count)
  $files | ForEach-Object {
    $lines = (Get-Content $_.FullName -ErrorAction SilentlyContinue | Measure-Object -Line).Lines
    [PSCustomObject]@{ Lines=$lines; Path=$_.FullName.Substring($Root.Length+1) }
  } | Sort-Object Lines -Descending | Select-Object -First 25 |
  ForEach-Object { W ('{0,6}  {1}' -f $_.Lines, $_.Path) }
}

W ''
W '## STEP 6 - package.json'
Get-Content (Join-Path $Root 'package.json') -ErrorAction SilentlyContinue | ForEach-Object { W $_ }

W ''
W '## STEP 7 - TOP-LEVEL SIZE BREAKDOWN'
Get-ChildItem -Path $Root -Force -ErrorAction SilentlyContinue | ForEach-Object {
  if ($_.PSIsContainer) {
    $size = (Get-ChildItem $_.FullName -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
  } else { $size = $_.Length }
  [PSCustomObject]@{ Name=$_.Name; SizeMB=[math]::Round($size/1MB,2) }
} | Sort-Object SizeMB -Descending | Select-Object -First 30 |
ForEach-Object { W ('{0,10} MB  {1}' -f $_.SizeMB, $_.Name) }

Write-Host ('Report written: ' + $Out) -ForegroundColor Green
