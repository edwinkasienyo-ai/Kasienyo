# Upload app.js + compose health fix script and run on VPS
$VpsHost = "46.202.135.220"
$RemoteBase = "/var/www/imis"
$Root = Split-Path $PSScriptRoot -Parent

$files = @(
  "src/app.js",
  "src/server.js",
  "src/config/registrationData.js",
  "src/config/cbcLibrary.js",
  "src/services/platformQuestionBankFileService.js",
  "docker-compose.prod.yml",
  "PASTE-FIX-CRASH-LOOP-NOW.txt",
  "PASTE-FIX-UNHEALTHY-NOW.txt"
)
foreach ($f in $files) {
  $local = Join-Path $Root $f
  if (-not (Test-Path $local)) { throw "Missing $local" }
  scp -o StrictHostKeyChecking=accept-new $local "root@${VpsHost}:${RemoteBase}/$($f.Replace('\','/'))"
}

ssh -o StrictHostKeyChecking=accept-new "root@${VpsHost}" "cd ${RemoteBase} && bash PASTE-FIX-CRASH-LOOP-NOW.txt"
