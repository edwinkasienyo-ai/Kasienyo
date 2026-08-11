$ProjectRoot = "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
Set-Location $ProjectRoot
Write-Host "Running deploy from: $ProjectRoot"
& (Join-Path $ProjectRoot "HOTFIX-REV-EC-COMPREHENSIVE.ps1")
