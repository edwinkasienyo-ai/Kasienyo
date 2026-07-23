# SMS Debug Report — Africa's Talking (rev118)

**Date:** 2026-05-24  
**Server:** `localhost:5002`

## Tasks Completed (1–17)

| # | Task | Status | Implementation |
|---|------|--------|----------------|
| 1 | dotenv loads at entry | ✅ | `src/server.js`, `src/app.js` — `require("dotenv").config()` |
| 2 | Verify AT credentials | ✅ | `AT_*` + `AFRICASTALKING_*` aliases in `smsService.resolveAtCredentials()` |
| 3 | Startup validation | ✅ | `ensureSmsProviderConfig()` in `src/server.js` — warns on missing creds, allows sandbox |
| 4 | `POST /api/test-sms` (SSD) | ✅ | `src/app.js` + alias `/api/health/messaging/test-sms` |
| 5 | Detailed logging | ✅ | `[sms] AT outbound`, response status, retry warnings |
| 6 | SDK / REST init | ✅ | REST API (form POST) — `africastalking` npm retained in package.json for future SDK use |
| 7 | Retry + backoff | ✅ | 3 retries, 800ms × attempt backoff for timeout/network/rate-limit |
| 8 | SMS queue | ✅ | In-memory async queue in `smsService.js` |
| 9 | Kenyan phone validation | ✅ | `isValidKenyanPhone()` — `+254[17]xxxxxxxx` |
| 10 | Sandbox mode | ✅ | `AFRICASTALKING_SANDBOX=true` or `AT_USERNAME=sandbox` |
| 11 | Dashboard SMS banner | ✅ | `hub.js` renderSystemConfigHub — health banner when SMS unavailable |
| 12 | Health check | ✅ | `/api/health`, `/api/health/sms`, `/api/health/messaging` |
| 13 | Centralized service | ✅ | `src/services/smsService.js`; `otpService.js` delegates SMS |
| 14 | `sms_log` table | ✅ | Created in `ensureRev46FinalizeTables()` |
| 15 | Send Test SMS button | ✅ | System Configuration hub — `#sysCfgTestSms` |
| 16 | Error handling | ✅ | auth, balance, rate limit, network, timeout, invalid phone |
| 17 | This report | ✅ | — |

## Failure Points Found & Fixed

### FP-1: No centralized SMS layer
**Symptom:** SMS logic embedded in `otpService.js` without retries, logging, or queue.  
**Fix:** New `src/services/smsService.js`.

### FP-2: No request timeout on AT REST calls
**Symptom:** Slow/unreachable AT API could block OTP login indefinitely.  
**Fix:** `fetchWithTimeout()` + `AbortController` (25s default).

### FP-3: Credential env naming mismatch
**Symptom:** Docs mention `AFRICASTALKING_*` but code only read `AT_*`.  
**Fix:** Alias resolution + `applySmsEnvAliases()` at startup.

### FP-4: No SMS audit trail
**Symptom:** No DB record of sent/failed messages.  
**Fix:** `sms_log` table + `logSmsAttempt()` on every send.

### FP-5: Test endpoint path
**Symptom:** Only `/api/health/messaging/test-sms` existed.  
**Fix:** Added `POST /api/test-sms` (SSD-only, same handler).

### FP-6: Invalid Kenyan numbers accepted
**Symptom:** Any E.164-ish number sent to AT.  
**Fix:** `isValidKenyanPhone()` enforced on test endpoint and AT send path.

## Environment Variables

```env
AT_API_KEY=atsk_...
AT_USERNAME=sandbox          # or live username
AT_FROM=IMIS                 # required for live (not sandbox)
AFRICASTALKING_API_KEY=      # alias for AT_API_KEY
AFRICASTALKING_USERNAME=     # alias for AT_USERNAME
AFRICASTALKING_SANDBOX=true  # forces sandbox username
SMS_FETCH_TIMEOUT_MS=25000
SMS_MAX_RETRIES=3
```

## Test Commands

```bash
# Health (no auth)
curl http://localhost:5002/api/health/sms

# Test SMS (requires SSD JWT)
curl -X POST http://localhost:5002/api/test-sms \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"phone":"+2547XXXXXXXX"}'
```

## Files Changed

- `src/services/smsService.js` (new)
- `src/services/otpService.js` (delegates SMS)
- `src/server.js` (startup validation, sms_log table)
- `src/app.js` (health endpoints, `/api/test-sms`)
- `public/modules/template-management/hub.js` (banner + test button)
- `.env.example`
