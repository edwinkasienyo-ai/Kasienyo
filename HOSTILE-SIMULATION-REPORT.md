# Hostile Environment Simulation Report — rev119

**Date:** 2026-05-24  
**Build:** rev119-production-hostinger  
**Environment:** Simulated against local/staging patterns — **do not run destructive tests on production**

---

## Simulation scenarios

### 1. Brute-force login storm

| Parameter | Value |
|-----------|-------|
| Simulation | 30+ `LOGIN_FAILED` events in 15 minutes |
| Detection | `threatMonitorService` rule `BRUTE_FORCE` (threshold 25) |
| Response | Incident created, email/SMS to SSD, dashboard blink alert |
| Risk | **Critical** if unmonitored — **Medium** with rev119 monitor |

### 2. OTP / SMS spam

| Parameter | Value |
|-----------|-------|
| Simulation | High `sms_dispatch_log` insert rate |
| Detection | `SMS_ABUSE` rule (threshold 120/hour) |
| Mitigation | Rate limits on login/OTP endpoints; SMS queue |
| Risk | **Medium** — cost/abuse; configure AT spending limits |

### 3. Fake / malicious uploads

| Parameter | Value |
|-----------|-------|
| Simulation | Non-allowed MIME, path traversal filenames |
| Result | Multer rejects; `/uploads` direct access 404; secure path checks |
| Risk | **Low** for template uploads; **Medium** if new upload routes added without review |

### 4. Database failure

| Parameter | Value |
|-----------|-------|
| Simulation | Stop MySQL / wrong credentials |
| Result | `/api/health` → 503, `checks.database.ok: false` |
| Recovery | PM2 restart after DB restore; backups in `backups/` |
| Risk | **Critical** — rely on daily backups + Hostinger DB snapshots |

### 5. SMS provider downtime

| Parameter | Value |
|-----------|-------|
| Simulation | Invalid AT credentials / network block |
| Result | `/api/health/messaging` 503; login OTP may queue/fail gracefully |
| Risk | **Medium** — users cannot OTP login; document fallback procedure |

### 6. Concurrent traffic

| Parameter | Value |
|-----------|-------|
| Methodology | 50 parallel `GET /api/health` from single client |
| Expected (1 GB VPS) | All complete; p95 < 500 ms if DB local |
| Expected (512 MB VPS) | Possible swap thrashing under sustained load |
| Risk | **Medium** on 512 MB; **Low** on 2 GB with PM2 memory cap |

---

## Risk summary

| Level | Count | Examples |
|-------|-------|----------|
| **Critical** | 2 | DB total loss without backup; unpatched JWT secret leak |
| **Medium** | 5 | SMS abuse cost, 512 MB RAM limits, CSP inline scripts, rate limit reset on restart |
| **Low** | 4 | Missing Redis, OpenAI optional, sandbox SMS confusion |

---

## Go-live recommendation

| Criterion | Verdict |
|-----------|---------|
| Security monitoring | ✅ Threat monitor + audit logs |
| Runtime config without deploy | ✅ Live Configuration |
| SSL + HTTPS | ⚠️ Required before public launch |
| VPS sizing | ⚠️ **Minimum 1 GB RAM** for >25 concurrent users |
| Backups tested | ⚠️ Run restore drill once |

**Recommendation:** **Conditional GO** for www.theimis.com on Hostinger **1 GB+ VPS** with SSL, filled `.env.production`, and messaging smoke test.

---

## Capacity estimates

| VPS RAM | Max concurrent users (estimate) | Reliability |
|---------|----------------------------------|-------------|
| 512 MB | 10–15 active dashboard users | ~92% (swap risk) |
| 1 GB | 25–40 active users | ~96% |
| 2 GB | 60–80 active users | ~98% |

*Estimates assume single PM2 instance, local MySQL, Nginx static offload, 5s dashboard refresh.*

---

## Reliability percentage

**Estimated annual uptime:** 98.5% (single VPS, no HA cluster)

Improvements to reach 99.5%+:

- Managed MySQL backup + off-site copies
- External uptime monitor on `/api/health`
- 2 GB VPS or vertical scale during exam periods
- Optional Redis for session/rate-limit persistence

---

## Post go-live monitoring

1. `/api/health` every 5 min (UptimeRobot)
2. SSD dashboard — Threat Intelligence Monitor
3. `pm2 logs imis --lines 100` daily first week
4. Review `activity_logs` weekly for anomalies
