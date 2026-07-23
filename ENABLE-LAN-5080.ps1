# Allow IMIS dev server (port 5080) from phones/tablets on the same Wi-Fi.
# Run PowerShell as Administrator.

$port = 5080
if ($env:PORT) { $port = [int]$env:PORT }

$ruleName = "IMIS Dev LAN TCP $port"

$existing = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
if ($existing) {
  Write-Host "Firewall rule already exists: $ruleName"
} else {
  New-NetFirewallRule `
    -DisplayName $ruleName `
    -Direction Inbound `
    -Protocol TCP `
    -LocalPort $port `
    -Action Allow `
    -Profile Private
  Write-Host "Created firewall rule: $ruleName (Private networks)"
}

Write-Host ""
Write-Host "Next steps:"
Write-Host "  1. Ensure .env has HOST=0.0.0.0 and PORT=$port"
Write-Host "  2. Restart IMIS (npm start)"
Write-Host "  3. Open http://localhost:$port/mobile-connect.html for QR + LAN URL"
Write-Host "  4. On phone (same Wi-Fi), open the LAN URL shown — NOT localhost"
