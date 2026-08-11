# One-time setup: SSH key for passwordless deploy
# Usage: .\SETUP-SSH-KEY.ps1

$ErrorActionPreference = "Stop"
$VpsHost = "46.202.135.220"
$keyPath = Join-Path $env:USERPROFILE ".ssh\id_ed25519_imis"
$pubPath = "$keyPath.pub"

if (-not (Test-Path $keyPath)) {
  Write-Host "Creating SSH key..."
  ssh-keygen -t ed25519 -f $keyPath -N '""'
}

Write-Host "Copying public key to root@${VpsHost} (enter VPS password one last time)..."
Get-Content $pubPath -Raw | ssh -o StrictHostKeyChecking=accept-new "root@${VpsHost}" "mkdir -p ~/.ssh; cat >> ~/.ssh/authorized_keys; chmod 700 ~/.ssh; chmod 600 ~/.ssh/authorized_keys"

Write-Host "Done. Future deploys will not ask for a password."
