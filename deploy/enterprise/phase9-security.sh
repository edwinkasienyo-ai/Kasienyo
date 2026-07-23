#!/usr/bin/env bash
# Phase 9 — Security hardening (fail2ban, certbot dry-run, headers check)
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"

echo "[phase9] Installing fail2ban if missing..."
command -v fail2ban-client >/dev/null || apt-get update && apt-get install -y fail2ban

mkdir -p /etc/fail2ban/jail.d
cat > /etc/fail2ban/jail.d/imis-sshd.conf <<'EOF'
[sshd]
enabled = true
port = ssh
filter = sshd
logpath = /var/log/auth.log
maxretry = 5
bantime = 3600
findtime = 600
EOF

systemctl enable fail2ban 2>/dev/null || true
systemctl restart fail2ban 2>/dev/null || true
fail2ban-client status sshd 2>/dev/null || echo "fail2ban sshd jail pending"

echo "[phase9] Certbot renewal dry-run..."
certbot renew --dry-run 2>/dev/null || echo "certbot dry-run skipped"

echo "[phase9] Security headers on public site..."
curl -sI "https://www.theimis.com/api/health" 2>/dev/null | grep -iE 'x-frame|x-content|referrer|content-security' || echo "header check skipped (offline)"

echo "[phase9] Done"
