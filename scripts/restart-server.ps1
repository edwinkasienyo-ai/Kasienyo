# Free port (or $env:PORT) then start IIMS — use -Dev for nodemon hot reload.
param(
  [switch]$Dev
)

$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if ($Dev) {
  Write-Host "[restart] Starting nodemon dev server (npm run dev)…"
  npm run dev
} else {
  node scripts/restart-server.js
}
