#!/usr/bin/env node
"use strict";
/**
 * Print steps to obtain IMIS_LOAD_TEST_TOKEN from browser localStorage.
 * Run: node scripts/print-load-test-token-help.js
 */
console.log(`
=== How to get IMIS_LOAD_TEST_TOKEN ===

METHOD 1 — Browser (easiest)
1. Log in at https://www.theimis.com/dashboard.html (HOI or teacher for institution 3).
2. Press F12 → Application tab → Local Storage → https://www.theimis.com
3. Copy the value of key "token" (long string starting with eyJ...).
4. On VPS:
   export IMIS_LOAD_TEST_TOKEN='paste-token-here'
   bash /var/www/imis/scripts/phase3-run-load-test.sh

METHOD 2 — Browser console (one click copy)
1. After login, press F12 → Console, paste:
   copy(localStorage.getItem('token'))
2. Token is copied to clipboard — paste into VPS export command above.

METHOD 3 — Windows PowerShell (if login returns token in API response)
Only works if your login completes without OTP in API:
  $body = @{ username='YOUR_USER'; password='YOUR_PASS'; portal_role='HEAD_OF_INSTITUTION'; institution_code='YOUR_CODE' } | ConvertTo-Json
  $r = Invoke-RestMethod -Uri 'https://www.theimis.com/api/auth/login' -Method POST -Body $body -ContentType 'application/json'
  $env:IMIS_LOAD_TEST_TOKEN = $r.token

Token expires (usually 24h) — get a fresh one before each full load test.
`);
