# Exam data — authoritative MySQL connection (Tier 1.7)

## Authoritative instance

All examination & assessment data (`exam_marks_records`, `exam_moderation_batches`,
`exam_merit_lists`, `exam_marks_entry_trail`, etc.) is served through **one** connection
pool: `src/config/db.js`.

| Environment | Recommended |
|-------------|-------------|
| PM2 / native host | `DB_HOST=127.0.0.1` `DB_PORT=3306` (native MySQL) |
| Docker dev only | `DB_PORT=3307` after `docker compose up -d mysql` |

**Do not** run exam workflow against two MySQL instances simultaneously. Docker MySQL
and host MySQL are separate databases — marks written to one will not appear in the other.

## Enforcement

- `src/config/db.js` connects only to `DB_PORT` from `.env` unless
  `DB_ALLOW_PORT_FALLBACK=1` is explicitly set (dev convenience only).
- Scripts under `scripts/` that touch exam tables should `require("../src/config/db")`
  rather than opening ad-hoc `mysql.createConnection` with alternate ports.
- Verify active connection: `node scripts/check-host-vs-docker-db.js`

## Phase 0 backup (required before Tier 1 migrations)

```powershell
mysqldump -h 127.0.0.1 -P 3306 -u root iims_school_system > backups/pre-tier1-$(Get-Date -Format yyyy-MM-dd).sql
```

Run `node scripts/tier1-duplicate-orphan-check.js` and review counts before
`sql/migrations/028_tier1_exam_remediation.sql`.

## Marks entry trail bootstrap

Before Tier 1.8 double-entry tests, ensure the audit trail table exists:

```bash
node scripts/ensure-exam-marks-entry-trail.js
```

This applies `sql/migrations/021_exam_marks_entry_trail.sql` if missing and adds
the `idempotency_key` column from migration 028 when absent.

## Nightly exam reconciliation (PM2 cron)

Schedule the nightly reconcile job on the VPS:

```bash
bash scripts/setup-pm2-exam-cron.sh
```

This registers a PM2 cron process: `0 2 * * * node scripts/nightly-exam-reconcile-cron.js`
(name: `imis-exam-nightly-reconcile`). Run `pm2 save` after setup so it survives reboots.
