# THE-IMIS — Full Production Replacement (www.theimis.com)

**Project:** THE-IMIS — Integrative Management Information System  
**Source:** `Desktop/BASIC EDUCATION` (this repository)  
**Target:** Hostinger VPS KVM 2 (2 vCPU, 8 GB RAM, 100 GB SSD)  
**Domain:** https://www.theimis.com  

This guide replaces the **old** production stack only after backups, rollback, and verification are complete. **Do not delete the old system until every checkpoint in Phase 1 passes.**

---

## Safety rules (non-negotiable)

- Do **not** drop or overwrite MySQL without a verified dump.
- Do **not** delete `uploads/`, `storage/`, or institution-scoped paths.
- Do **not** commit `.env` to git; copy it separately in backups.
- Keep OTP/MFA, Redis, and queue workers running during cutover tests.
- Old code removal happens **last** (Phase 11), after Phase 13 validation.

---

## Phase 1 — Full backup & recovery

On the **current production VPS** (as root or deploy user):

```bash
export APP_DIR=/var/www/imis   # adjust if different
export BACKUP_ROOT=/backups/theimis-$(date -u +%Y%m%dT%H%M%SZ)
sudo mkdir -p "$BACKUP_ROOT"/{source,database,uploads,nginx,ssl,env,pm2}
```

| Asset | Command / path |
|--------|----------------|
| Source | `tar -czf "$BACKUP_ROOT/source/app.tar.gz" -C "$(dirname "$APP_DIR")" "$(basename "$APP_DIR")"` |
| Database | `bash "$APP_DIR/scripts/backup-db.sh"` or `mysqldump` → `"$BACKUP_ROOT/database/imis.sql"` |
| Uploads | `tar -czf "$BACKUP_ROOT/uploads/uploads.tar.gz" -C "$APP_DIR" uploads storage` |
| Nginx | `cp -a /etc/nginx/sites-available/* "$BACKUP_ROOT/nginx/"` |
| SSL | `cp -a /etc/letsencrypt "$BACKUP_ROOT/ssl/"` (if present) |
| Env | `cp -a "$APP_DIR/.env" "$BACKUP_ROOT/env/.env.production"` |
| PM2 | `pm2 save && cp -a ~/.pm2 "$BACKUP_ROOT/pm2/"` |

Use repo scripts:

- `deploy/backup.sh` — quick DB + uploads snapshot  
- `deploy/enterprise-full-backup.sh` — timestamped tree under `/backups`  
- `deploy/restore.sh` — restore from snapshot  
- `deploy/rollback.sh` — git rollback + PM2 restart  

**Rollback test:** Restore DB + uploads to a **staging folder** and confirm login + one institution record before continuing.

---

## Phase 2 — Audit new system (local / staging)

From this repo on your PC or a staging VPS:

```bash
cd "Desktop/BASIC EDUCATION"
npm ci
npm run build          # frontend production bundle
node --check src/app.js
```

Verify:

- `/api/meta` returns `cbcLevels`, `gradeOptions`, `formOptions`
- Login, OTP/MFA, `/api/portal/current`
- Examination: Grade/Form → Learning Area → Stream cascade
- Upload path writes under `storage/` / `uploads/` (not BLOB in DB)
- PM2 **production** only (no `vite`, `nodemon`, or `npm run dev`)

---

## Phase 3 — Production optimization (CPU)

On VPS:

```bash
pm2 delete all 2>/dev/null || true
# Ensure ecosystem uses NODE_ENV=production, cluster or fork with max_memory_restart
pm2 start ecosystem.config.cjs --env production
pm2 save
```

- Disable dev watchers and Vite dev server.
- Enable Redis: `REDIS_URL`, session store, cache where configured.
- Run queue workers: `pm2 start` worker entries in ecosystem file.
- Nginx: gzip + brotli (if module available), HTTP/2, static asset caching.

---

## Phase 4 — Enterprise architecture

| Layer | Implementation |
|--------|----------------|
| Reverse proxy | Nginx → Node (PM2) on `127.0.0.1:5002` (or your `PORT`) |
| Sessions / cache | Redis |
| Async | Laravel-style queues via Node workers + Redis |
| Frontend | Built assets in `public/` (Vite build output) |
| Storage | `storage/institutions/{id}/…` — paths in DB only |

Sample configs: `deploy/nginx-themis-production.conf`, `deploy/hostinger-production-deploy.sh`

---

## Phase 5–7 — Multi-tenant, storage, HA

- Tenant isolation: `institution_id` on queries; scoped uploads per institution.
- Super System Developer: cross-tenant routes only for that role.
- Automated backups: cron `deploy/backup-cron.sh`
- Health: `deploy/health-check-cron.sh` → `/api/build-info`

---

## Phase 8 — Mobile

Test dashboards at 375px / 768px widths. Enterprise shell CSS is responsive; verify tables scroll inside `.dashboard-table-wrap`.

---

## Phase 9 — Dynamic CMS

Content and settings that change without redeploy use DB-backed APIs and cache bust (`/api/examinations/settings`, institution settings, CMS modules). After admin edits, call cache refresh endpoints or restart PM2 only if documented for that module.

---

## Phase 10 — Security

Confirm in production `.env`:

- Strong `JWT_SECRET`, `SESSION_SECRET`
- HTTPS only (`FORCE_HTTPS` / Nginx redirect)
- Rate limits on auth and OTP routes
- CSRF on mutating routes where enabled
- Upload MIME/size validation

---

## Phase 11 — Remove old system (only after Phases 1–10 + 13)

1. Final snapshot: run `deploy/enterprise-full-backup.sh` again.
2. `pm2 stop all`
3. Move old app: `mv /var/www/imis /var/www/imis.old.$(date +%Y%m%d)`
4. Upload **new** tree from `Desktop/BASIC EDUCATION` (rsync or git pull on server).
5. Restore `.env` from backup into new tree (merge new keys from `.env.production.example`).
6. `npm ci --omit=dev && npm run build`
7. Run migrations: `node scripts/run-migrations.js` (or project migration command)
8. Symlink or copy `uploads` + `storage` from backup if not rsynced in place.
9. Configure Nginx, Redis, PM2, SSL (certbot renew unchanged).
10. `pm2 start ecosystem.config.cjs --env production && pm2 save`

**Do not remove** `/var/www/imis.old.*` until 48–72 hours of stable operation.

---

## Phase 12 — Deploy commands (quick path)

```bash
# On VPS after code is in APP_DIR
cd /var/www/imis
bash deploy/hostinger-production-deploy.sh
# or
bash deploy/one-command-deploy.sh
```

Windows upload helper: `UPLOAD-AND-DEPLOY.ps1`, `RUN-DEPLOY.ps1`

---

## Phase 13 — Final validation checklist

- [ ] Login + MFA/OTP email/SMS  
- [ ] Institution dashboard loads; performance filters (grade/form/stream)  
- [ ] Admission learners; grade/form/stream  
- [ ] Examination: all tabs (Generation, Entry, Archives, Question Bank)  
- [ ] Timetable hub loads `/api/staff/teacher-timetable`  
- [ ] File upload + download  
- [ ] Reports / PDF exports  
- [ ] Queue jobs processing (SMS/email)  
- [ ] CPU &lt; 60% at idle; no dev processes in `pm2 list`  
- [ ] https://www.theimis.com/api/build-info returns production build id  

---

## Enterprise file layout (target)

Preserve URLs and APIs while organizing:

```
/frontend   → Vite/React sources (if split)
/backend    → src/ (Node API)
/storage    → uploads, institutions, archives
/deploy     → scripts, nginx, backup, rollback
/docs       → architecture & runbooks
```

Current repo remains a **combined** deploy unit; splitting is incremental and must not break routes.

---

## Support references

- `HOSTINGER-DEPLOYMENT-GUIDE.md`
- `VPS-DEPLOY-STEPS.md`
- `PRODUCTION-LAUNCH-CHECKLIST.md`
- `ULTRA-SIMPLE-DEPLOY.md`

**Emergency:** Restore from `$BACKUP_ROOT`, run `deploy/restore.sh`, revert Nginx, `pm2 restart all`.
