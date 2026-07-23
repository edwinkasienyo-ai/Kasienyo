# Central SMS Gateway — Reconciliation Report (Section 0)

**Date:** 2026-07-12  
**Spec:** `IMIS_CentralSMSGateway_CursorInstructions.md` v1 FINAL  
**Verdict:** **Existing Android relay found — REFACTOR, do not duplicate.**

---

## 1. What already exists (reuse)

| Component | Location | Status |
|-----------|----------|--------|
| Android SMS Gateway relay adapter | `src/services/comms/adapters/androidSmsGatewayRelayAdapter.js` | Working |
| Communication Center service | `src/services/comms/commsService.js` | Working |
| Message queue + worker | `commsWorker.js`, `commsRepository.js` | Working |
| DB tables | `comms_providers`, `comms_messages`, `comms_delivery_log`, `comms_audit_log`, `comms_events` | Working |
| API routes | `/api/comms/*` (14+ endpoints) | Working |
| Frontend hub | `public/js/imis-comms-center.js` | Working |
| Docker relay on VPS | `deploy/setup-sms-relay-vps.sh`, port `127.0.0.1:8081` | Working |
| Env sync | `scripts/sync-comms-sms-credentials.js`, `COMMS_SMS_*` | Working |
| Welcome SMS fallback to relay | `src/app.js` → `tryCommsRelayWelcomeSms()` | Working (v62) |
| Migration | `sql/migrations/025_comms_center_phase1.sql` | Applied |

**PM2 process name to preserve:** `imis` (comms worker runs in-process; no separate PM2 app today).

**Phone / SIM in production:** +254725757767 (Safaricom), device via `COMMS_SMS_DEVICE_ID`.

---

## 2. Separate stack (do not remove — wire through abstraction)

| Component | Location | Role |
|-----------|----------|------|
| Platform SMS | `src/services/smsService.js` | Africa's Talking + Twilio |
| OTP engine | `src/services/otpService.js` | Login / password-reset OTP |
| SMS audit | `sms_log` table | AT/Twilio send log |
| Config UI | `public/js/imis-sms-config-hub.js` | AT credentials (SSD) |
| Routes | `/api/security/sms/*` | Platform SMS health/test |

OTP and welcome credentials currently use **smsService (AT/Twilio)**, not the Android relay. Comms Center staff SMS uses **relay only**.

---

## 3. Spec mapping — reuse vs build new

| Spec section | Action |
|--------------|--------|
| **§0 Reconciliation** | This document |
| **§1 Non-interference** | Keep `/api/comms/*`, `comms_*` tables, `smsService`, `otpService` untouched during Phase 1 CSG |
| **§2 Provider abstraction** | **BUILD NEW** `smsProviderInterface.js` + register existing relay as `imis-central-sms-gateway`; later register AT/Twilio as plugins |
| **§3 Hardware / capacity** | **BUILD NEW** `csg_gateway_capacity`, multi-device support, admin capacity forecast |
| **§4 Multi-tenancy** | **EXTEND** — `comms_*` already has `institution_id`; add `csg_quota` per institution |
| **§5 Android gateway** | **REFACTOR** existing adapter + relay; add QR pairing, heartbeat table, device offline queue (incremental) |
| **§6 Device dashboard** | **BUILD NEW** under `/api/central-sms-gateway/devices` (or extend comms providers UI) |
| **§7 Message engine** | **REFACTOR** comms queue; add OTP priority lane (critical bypass) |
| **§8 OTP engine** | **BRIDGE** — otpService calls provider interface instead of smsService directly (no duplicate OTP tables) |
| **§9 Message queue** | **REFACTOR** comms queue states + idempotency key (partially exists) |
| **§10 Templates** | **BUILD NEW** `csg_templates` |
| **§11 Automation** | **BUILD NEW** event subscribers |
| **§12 Analytics** | **BUILD NEW** `csg_*` analytics views |
| **§13 Security** | **EXTEND** existing `commsEncryption.js` + audit |
| **§14 Testing** | **BUILD NEW** `TEST_REPORT.md` + isolation tests |
| **§15 Deployment** | Optional PM2 `imis-csg-worker` only if in-process worker becomes bottleneck |
| **§16 Documentation** | **BUILD NEW** admin/technical guides |

---

## 4. Provider registration plan

Register in new `csg_providers` table (do not duplicate `comms_providers` rows):

| `provider_key` | `type` | Source |
|----------------|--------|--------|
| `imis-central-sms-gateway` | `android_gateway` | Wrap `AndroidSmsGatewayRelayAdapter` |
| `africas-talking` | `api_gateway` | Wrap `smsService.sendSmsViaAfricasTalking` |
| `twilio` | `api_gateway` | Wrap `smsService.sendSmsViaTwilio` |

Business logic (announcements, staff SMS, OTP) calls **interface only**, never adapter directly.

---

## 5. Routes namespace

| Keep (unchanged) | Add (new namespace) |
|------------------|---------------------|
| `/api/comms/*` | `/api/central-sms-gateway/*` |
| `/api/security/sms/*` | CSG admin: devices, capacity, templates, analytics |

Communication Center UI can remain; CSG admin dashboard is a new SSD/ICT module tab.

---

## 6. Risks if built wrong

- **Duplicate relay clients** → two queues, duplicate SMS, conflicting device auth  
- **Replacing otpService** → breaks login; must bridge only  
- **Renaming `comms_*` tables to `csg_*` in place** → breaks production; use views or gradual migration  
- **Single device at scale** → spec §3 capacity ceiling; must show in admin UI  

---

## 7. Recommended implementation phases

1. **Phase A (1–2 days):** `smsProviderInterface.js`, `csg_providers` DDL, register `imis-central-sms-gateway`, `/api/central-sms-gateway/health` — **DONE (v63)**
2. **Phase B:** Bridge `queueStaffSms` → interface; OTP critical lane via interface — **DONE (v63)**
3. **Phase C:** Multi-device + `csg_gateway_capacity` + capacity forecast dashboard — **DONE (v63)**
4. **Phase D:** Templates, automation, full TEST_REPORT.md — **DONE (v63)** — automation rules table seeded; event wiring incremental

**Deploy:** `RUN-DEPLOY-V63.ps1`

---

## 8. Summary
|---|------|
| Files/modules reused | 12+ |
| New modules required | ~8 (interface, csg tables, CSG routes, device dashboard, capacity, templates, tests, docs) |
| Duplicate stacks to avoid | 1 (second Android relay) |
| Existing routes to preserve | All `/api/comms/*` and `/api/security/sms/*` |

**Next step:** Run `RUN-DEPLOY-V63.ps1` on VPS and verify SMS Gateway tab + health endpoint.
