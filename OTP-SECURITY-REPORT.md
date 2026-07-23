# OTP Security Report — rev120

**Build:** `ui-deploy-rev120-enterprise-otp-templates`

---

## Architecture

| Layer | Implementation |
|-------|----------------|
| Generation | `crypto.randomInt(100000, 1000000)` — 6-digit CSPRNG |
| Storage | `otp_verifications.hashed_otp` — bcrypt (never plain text) |
| Delivery | `smsService.js` → Africa's Talking (sandbox/production) |
| Legacy sessions | `otp_sessions` retained for email/login flows |

---

## Controls

| Control | Setting |
|---------|---------|
| Expiry | `OTP_EXPIRY_MINUTES` (default 5) |
| Max verify attempts | `OTP_MAX_VERIFY_ATTEMPTS` (default 3) |
| Resend cooldown | `OTP_RESEND_COOLDOWN_SECONDS` (default 60) |
| Phone rate limit | `OTP_SEND_MAX_PER_PHONE` per 15 min window |
| IP rate limit | `OTP_SEND_MAX_PER_IP` per 15 min window |
| Replay prevention | `verified=1`, `used_at` set on success |
| Brute force | Attempt counter increments; OTP invalidated at max |

---

## API surface

| Method | Route | Auth |
|--------|-------|------|
| POST | `/api/otp/send` | Public (rate limited) |
| POST | `/api/otp/verify` | Public (rate limited) |
| POST | `/api/otp/resend` | Public (rate limited) |
| POST | `/api/otp/invalidate` | Public (rate limited) |
| GET | `/api/otp/audit` | SSD only |

---

## Purposes

`register` | `reset` | `login` | `admin`

---

## Threat integration

High SMS volume triggers `SMS_ABUSE` rule in `threatMonitorService.js`. Failed verifications visible in `/api/otp/audit` and `/api/health` → `checks.otp`.

---

## Env vars

See `.env.example` — `AT_API_KEY`, `AT_USERNAME`, `AFRICASTALKING_SANDBOX`, `OTP_*` family.
