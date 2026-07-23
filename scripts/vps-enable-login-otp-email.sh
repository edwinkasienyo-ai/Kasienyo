#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis

set_kv() {
  local k="$1" v="$2"
  if grep -q "^${k}=" .env 2>/dev/null; then
    sed -i "s|^${k}=.*|${k}=${v}|" .env
  else
    echo "${k}=${v}" >> .env
  fi
}

# Re-enable login OTP (was temporarily disabled for exam period)
set_kv IMIS_OTP_DISABLED 0
set_kv IMIS_LOGIN_REQUIRE_OTP true
set_kv IMIS_LOGIN_OTP_DEFAULT_CHANNEL email
set_kv OTP_CHANNEL email

# Production Africa's Talking (sandbox only delivers to verified test numbers)
if grep -q '^AT_USERNAME=sandbox' .env 2>/dev/null; then
  set_kv AT_USERNAME IMIS
fi
set_kv SMS_ENABLED true
set_kv AT_SENDER_ID THEIMIS
set_kv SMS_DEFAULT_SENDER THEIMIS
set_kv AFRICASTALKING_SANDBOX false

# Ensure welcome email From address
set_kv EMAIL_FROM_ADDRESS support@theimis.com
set_kv SMTP_FROM '"THE-IMIS <support@theimis.com>"'
set_kv EMAIL_FROM_NAME THE-IMIS

sed -i 's/\r$//' scripts/vps-enable-login-otp-email.sh 2>/dev/null || true
pm2 restart imis --update-env
sleep 4

echo '--- OTP / email env ---'
grep -E '^(IMIS_OTP|IMIS_LOGIN|OTP_CHANNEL|AT_USERNAME|AT_SENDER|SMTP_USER|EMAIL_FROM)' .env | sed 's/PASS=.*/PASS=***/'
