# Copy SMTP + SMS + OTP settings from local .env into VPS /var/www/imis/.env
# Usage: .\scripts\hotfix-messaging-env-to-vps.ps1

$VpsHost = "46.202.135.220"
$RemoteBase = "/var/www/imis"
$Root = Split-Path $PSScriptRoot -Parent
$LocalEnv = Join-Path $Root ".env"

if (-not (Test-Path $LocalEnv)) {
  Write-Error "Missing $LocalEnv - configure SMTP_* and AT_* locally first."
  exit 1
}

$KeyPrefixes = @(
  "SMTP_", "EMAIL_", "SENDGRID_", "LIST_UNSUBSCRIBE_",
  "AT_", "AFRICASTALKING_", "TWILIO_",
  "OTP_", "IMIS_LOGIN_REQUIRE_OTP", "IMIS_CONSOLE_OTP"
)

$partial = Join-Path $env:TEMP "imis-messaging.partial.env"
$matched = New-Object System.Collections.Generic.List[string]
foreach ($line in Get-Content $LocalEnv -Encoding UTF8) {
  $t = $line.Trim()
  if (-not $t -or $t.StartsWith("#")) { continue }
  $eq = $t.IndexOf("=")
  if ($eq -lt 1) { continue }
  $key = $t.Substring(0, $eq).Trim()
  $hit = $false
  foreach ($p in $KeyPrefixes) {
    $bare = $p.TrimEnd("_")
    if ($key -eq $bare -or $key.StartsWith($p)) { $hit = $true; break }
  }
  if ($hit) { [void]$matched.Add($line) }
}

if ($matched.Count -lt 3) {
  Write-Error "Too few messaging keys in .env. Need SMTP_HOST, SMTP_USER, SMTP_PASS and/or AT_API_KEY."
  exit 1
}

$utf8NoBom = New-Object System.Text.UTF8Encoding $false
[System.IO.File]::WriteAllLines($partial, $matched.ToArray(), $utf8NoBom)
Write-Host "Prepared $($matched.Count) messaging keys (values not shown)."

scp -o StrictHostKeyChecking=accept-new $partial "root@${VpsHost}:${RemoteBase}/messaging.partial.env"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$ScriptsToUpload = @(
  "scripts\merge-messaging-env-on-vps.sh",
  "scripts\apply-messaging-backend-on-vps.sh"
)
foreach ($rel in $ScriptsToUpload) {
  $local = Join-Path $Root $rel
  if (Test-Path $local) {
    $remotePath = "$RemoteBase/" + ($rel -replace '\\', '/')
    scp -o StrictHostKeyChecking=accept-new $local "root@${VpsHost}:${remotePath}"
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  }
}

$BackendFiles = @(
  "src\services\otpService.js",
  "src\app.js",
  "src\server.js"
)
foreach ($f in $BackendFiles) {
  $local = Join-Path $Root $f
  if (Test-Path $local) {
    scp -o StrictHostKeyChecking=accept-new $local "root@${VpsHost}:${RemoteBase}/$($f.Replace('\','/'))"
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  }
}

$remoteCmd = "cd ${RemoteBase}; chmod +x scripts/merge-messaging-env-on-vps.sh scripts/apply-messaging-backend-on-vps.sh; bash scripts/apply-messaging-backend-on-vps.sh; bash scripts/merge-messaging-env-on-vps.sh; bash PASTE-RELOAD-ENV-NOW.txt 2>/dev/null || true"
ssh -o StrictHostKeyChecking=accept-new "root@${VpsHost}" $remoteCmd
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Remove-Item -Force $partial -ErrorAction SilentlyContinue
Write-Host ''
Write-Host 'Check: https://www.theimis.com/api/health/messaging'
Write-Host '  email_channel_ready and sms_channel_ready should be true.'
Write-Host 'Then test login OTP (email and SMS).'
