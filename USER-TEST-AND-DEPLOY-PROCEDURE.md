# IMIS — User Test & Deploy Procedure

**Plain-language guide** for checking what works, fixing issues on your PC, testing locally, and only then updating the live website.

**Project folder:** `C:\Users\PSC-0013\Desktop\BASIC EDUCATION`  
**Local test address:** http://localhost:5002  
**Live website:** https://www.theimis.com

---

## Quick answers

| Question | Answer |
|----------|--------|
| Can I still check all missing parts? | **Yes.** Use Phase 1 below, the module checklist file, and the built-in **System Configuration → Health Check** in the dashboard. |
| How are corrections done? | **On your PC first** (in Cursor), then test locally, then deploy. Do not edit files directly on the VPS. |
| How do I test before the website? | Run `npm start` on your PC and open http://localhost:5002 — full steps in Phase 3. |
| When is it safe to go live? | Only after local tests pass (Phase 3) — then deploy (Phase 4) and verify (Phase 5). |

---

## Phase 1 — Check what is working vs missing

Do this **before** any deploy. You are auditing, not fixing yet.

### 1A. Open the reference lists

| Document | What it tells you |
|----------|-------------------|
| `MODULE-REGISTRY.md` | Every sidebar group, sub-module, and public portal |
| `MODULE-STATUS-CHECKLIST.md` | Table of modules with working / partial / missing status |
| `FULL-AUDIT-HOSTING-READY.md` | Detailed audit from rev115 (most items marked Working) |
| `EXAM-MODULE-AUDIT.md` | Examination tabs — legacy UI is complete; some JS stub files are empty on purpose |

### 1B. Run the app locally (needed for hands-on audit)

See Phase 3 for full setup. Minimum:

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
npm install
npm start
```

Open http://localhost:5002 and log in with your test account.

### 1C. Confirm which code version is running

1. Open http://localhost:5002/api/build-info in the browser (or use dashboard after login).
2. Note the `build_stamp` value (e.g. `rev135-production-live`).
3. On the login page or dashboard, hard-refresh with **Ctrl+F5** so you are not seeing an old cached page.

If the build stamp is old, stop other Node processes and restart:

```powershell
npm run restart
```

### 1D. Walk the sidebar (manual checklist)

Log in and click **each main sidebar group**, then **each sub-module tile**:

- Does the page load (not blank)?
- Can you see forms, tables, or buttons?
- Try **one simple action** per module (e.g. open a list, save a draft, run a search).

**Tip:** If a module does not appear at all, it may be **Access Control** — your user may not have that module granted. Super System Developer accounts see everything.

### 1E. Use the automatic health scan (SSD / System Configuration)

1. Log in as Super System Developer.
2. Open **Governance → System Configuration**.
3. Click **Health Check / Scan**.
4. Review modules marked `working`, `partial`, `error`, or `disabled`.

This calls `GET /api/system/module-health` and checks UI files plus database probes.

### 1F. Check public portals (no dashboard login)

| Portal | Local URL |
|--------|-----------|
| Login | http://localhost:5002/ |
| Institution application | http://localhost:5002/institution-application.html |
| Admission portal | http://localhost:5002/admission-portal.html |
| Vacancies | (linked from login page index) |

For each: page loads, form fields work, submit shows success or validation message.

### 1G. Write down problems

Use the bug report format in the section **How to report a bug** below. Keep a simple list: page name, what you clicked, what you expected, what happened.

---

## Phase 2 — Fix on your PC in Cursor (local)

All code changes happen **here**, not on the live server.

### 2A. Workflow

1. Open the project folder in **Cursor**.
2. Describe the problem clearly (page, button, error message, screenshot).
3. Ask Cursor to fix the specific issue — one module or bug at a time works best.
4. Save files. Cursor edits files under `public/`, `src/`, `deploy/`, etc.

### 2B. What gets edited (typical)

| Area | Folder / files |
|------|----------------|
| Dashboard screens | `public/dashboard.js`, `public/dashboard.html` |
| Login & portals | `public/index.html`, `public/main.js`, `public/admission-portal.js` |
| Examination sub-modules | `public/modules/examinations/` |
| Server / API | `src/app.js`, `src/server.js`, `src/services/` |
| Deploy scripts | `VPS-FIX-NOW.sh`, `UPLOAD-AND-DEPLOY.ps1`, `deploy/` |

### 2C. Rules

- **Never** paste passwords into chat or into new markdown files.
- **Never** edit production `.env` on the VPS by hand unless you know exactly what you are changing — use the deploy scripts.
- Fix and test **locally first** (Phase 3). Deploy only when satisfied.

### 2D. Optional syntax check (after backend changes)

```powershell
npm run check
```

---

## Phase 3 — Test locally at http://localhost:5002

**Do not deploy until these steps pass.**

### 3A. First-time or fresh PC setup

1. Copy environment file:
   ```powershell
   copy .env.example .env
   ```
2. Edit `.env` if needed: database host, port **5002**, `FRONTEND_ORIGIN=http://localhost:5002`.
3. Ensure MySQL is running and database exists (see `README.md` — `sql/schema.sql` and `sql/seed.sql`).
4. Install and start:
   ```powershell
   npm install
   npm start
   ```
5. Read the terminal line that says **URL:** — use that exact address (should be port **5002**).

**Windows one-shot setup (optional):**

```powershell
npm run autofix:win
```

This installs dependencies, can import SQL, and starts dev mode.

### 3B. If port 5002 is busy

```powershell
npm run restart
```

Or stop Node manually, then `npm start` again. Avoid opening `:5003` unless you intentionally enabled port fallback in `.env`.

### 3C. Core smoke test (every time before deploy)

| Step | Action | Pass? |
|------|--------|-------|
| 1 | Open http://localhost:5002/ — login page loads, no errors | ☐ |
| 2 | Log in (portal role, institution if needed, username, OTP if enabled) | ☐ |
| 3 | Dashboard loads — KPI area or module area visible | ☐ |
| 4 | Open **one module you changed** — verify the fix | ☐ |
| 5 | Open http://localhost:5002/api/health — JSON shows OK | ☐ |
| 6 | Open http://localhost:5002/api/build-info — build stamp looks current | ☐ |
| 7 | Hard refresh dashboard: **Ctrl+F5** | ☐ |

### 3D. Module testing checklist (local)

Use your real role or an SSD test account. Tick each area you care about:

**Authentication & dashboards**

- ☐ Login — wrong password shows clear error (does not lock account on first try)
- ☐ OTP — code arrives (console/email/SMS per your `.env`)
- ☐ Enterprise Dashboard (SSD)
- ☐ Institution Dashboard
- ☐ Profile / password change (if testing auth)

**Registration & admission**

- ☐ Institution registration (SSD)
- ☐ User registration
- ☐ Learners registration — add or view one learner
- ☐ Admission portal — submit test application (use test email)

**Staff & academic**

- ☐ Teacher profile — view or add
- ☐ Attendance register — open and load
- ☐ Timetable — open AI or class view
- ☐ Examinations — open **Exam Generation**, **Exam Entry**, **Gradebook** (at least one)
- ☐ Learner daily register — mark attendance

**Finance, HR, communication**

- ☐ Fee structure or fee payments — open list
- ☐ HR leave — open workspace
- ☐ Announcements — open list
- ☐ Notifications / requests hub — loads queue

**Governance (SSD)**

- ☐ Access Control — module rights tree loads
- ☐ System Configuration — health scan runs
- ☐ Templates — list loads

**Public portals**

- ☐ Institution application portal
- ☐ Admission portal track status
- ☐ Vacancies (if used)

### 3E. Mobile testing (local)

1. Find your PC’s local IP (e.g. `ipconfig` → IPv4 address).
2. On phone, same Wi‑Fi: `http://YOUR_PC_IP:5002/` (firewall must allow port 5002).
3. Check: login form usable, sidebar/menu on dashboard, buttons tap correctly, no horizontal scroll breaking layout.

Production mobile test: repeat on https://www.theimis.com after Phase 5.

### 3F. When local test fails

- Note the exact error (browser message or terminal log).
- Report using the bug template below.
- Fix in Cursor (Phase 2), then repeat Phase 3 — **do not deploy yet**.

---

## Phase 4 — Deploy to production (only after local tests pass)

### 4A. Recommended path — Windows (easiest)

1. Close unnecessary apps; ensure local tests passed.
2. In File Explorer, open the project folder.
3. **Double-click `RUN-DEPLOY.bat`**
   - This runs `UPLOAD-AND-DEPLOY.ps1` with safe PowerShell settings.
4. Enter your **VPS SSH password** when `scp` / `ssh` prompts (not stored in any project file).
5. Wait 2–5 minutes — upload, Docker rebuild, health check.
6. Check log in `logs/upload-deploy-*.log` if something fails.

**What the deploy does:**

- Packages project → uploads to VPS `/var/www/imis`
- Runs **`VPS-FIX-NOW.sh`** on the server (Docker app + MySQL + Redis + nginx)
- Does **not** wipe the database (`docker compose down` without `-v`)

### 4B. If Windows upload fails — VPS web terminal only

See `FIX-NOW-README.txt` Path 2:

```bash
cd /var/www/imis
bash PASTE-ON-VPS.sh
```

Or, if scripts already uploaded:

```bash
cd /var/www/imis
bash VPS-FIX-NOW.sh
```

**Important:** Always `cd /var/www/imis` first — not `/root`.

### 4C. What NOT to run on the VPS

| Script | When to use | When NOT to use |
|--------|-------------|-----------------|
| **`VPS-FIX-NOW.sh`** | Normal deploy and full Docker repair | — |
| **`RUN-DEPLOY.bat` / upload script** | From Windows to upload + run VPS-FIX-NOW | Do not paste PowerShell into Linux terminal |
| **`DEPLOY-RUN-NOW.sh`** | **Never for current setup** | Conflicts with Docker (installs host nginx + PM2) |
| **`FIX-502-NOW.sh`** | Quick 502 fix inside Docker stack | Not a substitute for full deploy |
| **`FIX-502-HOST-NGINX.sh`** | **Only when SSL is on** and site shows **502** from host nginx | **Do not** use for first-time setup or when only Docker nginx serves the site — it repairs **host SSL nginx → Docker :8080** |
| **`FIX-MYSQL-PASSWORD.sh` / `RECOVER-MYSQL-NOW.sh`** | Database auth emergencies only | Not for routine code updates |

**Simple rule:**

- **Routine code update:** Windows `RUN-DEPLOY.bat` → runs `VPS-FIX-NOW.sh`.
- **Site is https://www.theimis.com but shows 502 Bad Gateway:** SSH in, `cd /var/www/imis`, then `bash FIX-502-HOST-NGINX.sh` (SSL proxy repair).
- **Site completely down / fresh VPS:** `VPS-FIX-NOW.sh` or `PASTE-ON-VPS.sh` — not host-nginx SSL fix first.

See also: `ULTRA-SIMPLE-DEPLOY.md`, `FIX-NOW-README.txt`.

---

## Phase 5 — Verify on www.theimis.com

After deploy:

| Check | URL / action |
|-------|----------------|
| Health | https://www.theimis.com/api/health |
| Build info | https://www.theimis.com/api/build-info |
| Login | https://www.theimis.com/ |
| Dashboard | https://www.theimis.com/dashboard.html — **Ctrl+F5** hard refresh |
| Changed module | Open the exact module you fixed and repeat your Phase 3 test |
| Mobile | Phone browser — login + one dashboard module |

If health fails but local works, see `FIX-NOW-README.txt` — check `docker ps` and `docker logs imis_app` on VPS (via SSH).

---

## How to report a bug

Copy this template when asking for a fix in Cursor or support:

```
Page: [e.g. Dashboard → Examinations → Exam Entry]
URL: [http://localhost:5002/... or https://www.theimis.com/...]
Role: [e.g. Head of Institution, SSD]
What I clicked: [e.g. "Save marks", "Generate exam"]
Expected: [what should happen]
Actual: [what happened — blank page, error text, nothing saved]
Screenshot: [attach if possible]
Browser: [Chrome / Edge / phone Safari]
Build stamp: [from /api/build-info]
```

**Good reports** name the exact sidebar path and one action. **Avoid** sharing passwords or OTP codes in reports.

---

## npm scripts reference

| Command | Purpose |
|---------|---------|
| `npm start` | Run server on port 5002 (production mode locally) |
| `npm run dev` | Run with auto-reload (development) |
| `npm run restart` | Kill stale Node, start clean on 5002 |
| `npm run check` | Syntax-check main server files |
| `npm run autofix:win` | Windows automated setup + dev start |

---

## Summary flow (print this)

```
1. AUDIT  → MODULE-STATUS-CHECKLIST + sidebar walk + health scan
2. FIX    → Cursor on PC (not on VPS)
3. TEST   → npm start → http://localhost:5002 → checklist ☐
4. DEPLOY → RUN-DEPLOY.bat (only if step 3 passed)
5. VERIFY → https://www.theimis.com + Ctrl+F5 + mobile spot-check
```

You can audit everything at any time. Corrections are made locally, proven on localhost:5002, then pushed to production with the deploy script.
