# Central SMS Gateway — Admin Guide

## Overview

THE-IMIS Central SMS Gateway (CSG) is an independent SMS provider layer behind `/api/central-sms-gateway/*`. It wraps:

- **Android relay** (`imis-central-sms-gateway`) — existing Communication Center phone gateway
- **Africa's Talking** (`africas-talking`) — platform API SMS
- **Twilio** (`twilio`) — optional fallback

Existing `/api/comms/*` and Communication Center UI are unchanged. CSG adds provider abstraction, quotas, capacity tracking, and OTP critical lane.

## Capacity ceiling (important)

The current production gateway is **one Android device** on a **consumer Safaricom SIM**. Practical limits:

- Daily send cap per device (default **500**/day, configurable via `COMMS_SMS_DAILY_LIMIT`)
- Single point of failure if device loses power or network
- Consumer SIMs may be throttled for bulk/non-conversational traffic

At **~1,600 schools**, projected volume will exceed one-device capacity. The **SMS Gateway** tab in Communication Center shows:

- Total daily gateway capacity
- Projected daily volume
- Days-to-saturation estimate
- Recommendation to register **Africa's Talking bulk sender** for OTP/critical traffic

## Environment variables

| Variable | Default | Purpose |
|----------|---------|---------|
| `CSG_ENABLED` | `1` | Set `0` to disable CSG and use legacy smsService only |
| `CSG_WORKER_INTERVAL_MS` | `2500` | CSG queue poll interval |
| `COMMS_SMS_RELAY_URL` | `http://127.0.0.1:8081` | Android relay base URL |
| `COMMS_SMS_DEVICE_ID` | — | Registered device key |
| `COMMS_SMS_DAILY_LIMIT` | `500` | Per-device daily cap |

## Admin UI

**Dashboard → Communication Center → SMS Gateway**

Shows provider health, registered devices, sent/limit today, and capacity forecast.

## API endpoints (ICT / SSD)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/central-sms-gateway/health` | Public | Provider + device health |
| GET | `/api/central-sms-gateway/capacity` | Staff | Today's capacity per device |
| GET | `/api/central-sms-gateway/capacity/forecast` | Staff | Scale planning forecast |
| POST | `/api/central-sms-gateway/send` | Staff | Queue or critical-send SMS |
| GET | `/api/central-sms-gateway/messages` | Staff | Institution message log |
| GET/POST | `/api/central-sms-gateway/templates` | Staff | Message templates |

## OTP critical lane

Login and password-reset OTP SMS use **priority: critical**. The CSG worker processes critical messages **before** bulk queue. Provider chain tries Africa's Talking first (priority 10), then Twilio, then Android relay.

Disable CSG OTP routing: `CSG_ENABLED=0` (falls back to direct smsService).

## Adding a second gateway device

1. Register device in `csg_gateway_devices` (or POST heartbeat with new `device_key` after DB seed).
2. Set `institution_scope` JSON if device serves specific schools only.
3. Configure `daily_limit` and `priority` (lower number = higher priority).

## Per-institution quotas

Default: **200 SMS/day**, **5000/month** per institution (`csg_institution_quota`). Prevents one school exhausting shared gateway capacity.

## Migration

```bash
node scripts/run-csg-migration.js
pm2 restart imis
```

## Troubleshooting

| Symptom | Check |
|---------|-------|
| Health shows relay offline | Docker relay on `127.0.0.1:8081`, SMS Gateway app online |
| OTP not sent | `AT_USERNAME=IMIS` (not sandbox), `CSG_ENABLED=1`, AT credentials |
| Staff SMS stuck | Comms worker log `[comms_worker]`; relay phone permissions |
| Quota exceeded | `csg_institution_quota` for institution |

## Security

- API keys in provider config stored in DB (`config_json`); use existing comms encryption patterns for secrets.
- All admin sends audited in `csg_audit_log`.
- OTP events logged in `csg_otp_audit` (phone masked).
