# Production frontend browser compatibility report

**Date:** 2026-06-02  
**Issue:** Live dashboard at https://www.theimis.com shows `global is not defined` (stale VPS bundle + Node-isms in browser).  
**Scope:** `public/` static assets only (no API/DB/auth changes).

---

## 1. Grep audit (`public/`)

Patterns: bare `global` (excluding IIFE parameter `global`), `process`, `Buffer`, `module.exports`, `require(`.

### 1.1 Bare / Node `global` identifier

| File | Lines | Risk | Notes |
|------|-------|------|-------|
| `public/index.html` | 18 (removed) | Was inline shim | Replaced by `/imis-browser-polyfill.js` |
| `public/dashboard.html` | 19–20 (removed) | Was inline shim | Replaced by central polyfill |
| `public/dashboard-photo-layout.js` | 6 | **Fixed** | Uses `root = window \|\| globalThis`, not bare `global` |
| `public/modules/template-engine/template-preview.js` | 3, 5, 9, 68 | Low | IIFE param `(global)`; invoked `})(window)` |
| `public/modules/template-engine/template-generator.js` | 3, 99 | Low | IIFE param; `})(window)` |
| `public/modules/template-management/hub.js` | 3, 7–1259 | Low | IIFE param; `})(window)` |
| `public/modules/control-centre/requests-hub.js` | 3, 27–466 | Low | IIFE param; `})(window \|\| globalThis)` |
| `public/modules/misconduct/hub.js` | 6, 42–607 | Low | IIFE param; `})(window \|\| globalThis)` |
| `public/modules/shared/enterprise-actions.js` | 7, 58–59 | Low | IIFE param |
| `public/modules/content-management/hub.js` | 6, 40–227 | Low | IIFE param |
| `public/dashboard.js` | 3027, 19760, 23031 | None | String literals / URL `/api/search/global` only |

**Production root cause:** VPS still serving an older `dashboard-photo-layout.js` that referenced bare `global`. Local tree already uses `root` (line 6).

### 1.2 `process`

| File | Lines | Risk |
|------|-------|------|
| *(none in app JS)* | — | No `process.env` in `public/*.js` |
| `public/dashboard.js` | many | False positives: UI class `ax-btn--process`, copy "process" |

### 1.3 `Buffer`

No matches in `public/` application scripts.

### 1.4 `module.exports` / `require(`

| File | Lines | Risk |
|------|-------|------|
| `public/vendor/jsQR.js` | 3, 30, 36, 16+ | **Vendor UMD** | Webpack bundle; uses `module.exports` only inside UMD wrapper when `typeof module === 'object'`. Safe in browser branch (`root["jsQR"] = factory()`). |

No `require(` calls in non-vendor `public/**/*.js`.

### 1.5 HTML shells with JS (polyfill injection status)

| File | Scripts | Polyfill first |
|------|---------|----------------|
| `dashboard.html` | dashboard.js, modules, vendor | Yes (`imis-browser-polyfill.js`, `imis-frontend-guard.js`) |
| `index.html` | main.js, pwa-register | Yes |
| `admission-portal.html` | portals-shared, admission-portal | Yes |
| `institution-application.html` | portals-shared, institution-application | Yes |
| `vacancies-portal.html` | portals-shared, vacancies-portal | Yes |
| `status.html` | status.js | Yes |
| `offline.html` | offline.js | Yes |
| Legal/static pages (`about.html`, etc.) | none | N/A |

Cache-bust after hotfix: `dashboard.js?v=209`, `dashboard-photo-layout.js?v=209`, polyfill/guard `?v=1`.

---

## 2. Fixes applied (local)

1. **`public/imis-browser-polyfill.js`** — sync IIFE: `global`, `process.env`, stub `Buffer`, `module.exports`.
2. **`public/imis-frontend-guard.js`** — `error` / `unhandledrejection`, log-once, suppress compat alert spam, optional toast.
3. **HTML shells** — polyfill + guard as first scripts (no `defer`); removed duplicate inline `var global` from dashboard/index.
4. **`dashboard-photo-layout.js`** — verified `root` (no bare `global`).
5. **`dashboard.js`** — `DASHBOARD_AUTO_REFRESH_MS = 60_000`; admission ribbon poll `120_000`; in-flight guards for auto-refresh and ribbon; `safePhotoDashboardCall()` try/catch around photo-layout hooks; `document.hidden` skip unchanged.
6. **`src/app.js`** — `imis-browser-polyfill.js` and `imis-frontend-guard.js` added to `noCacheStaticBasenames` (must-revalidate when served via Express).
7. **Deploy helpers** — `scripts/hotfix-public-to-vps.ps1`, updated `HOTFIX-PUSH-TO-VPS.ps1`, `PASTE-HOSTINGER-REPLACE-NOW.txt` note.

---

## 3. Deploy steps (VPS)

From repo root on Windows (SSH password when prompted):

```powershell
.\scripts\hotfix-public-to-vps.ps1
```

Or:

```powershell
.\HOTFIX-PUSH-TO-VPS.ps1
```

On VPS:

```bash
cd /var/www/imis && docker compose -f docker-compose.prod.yml restart nginx app
```

Optional: copy `src/app.js` if Node static middleware is rebuilt/restarted from image (polyfill no-cache basename).

---

## 4. Verification checklist

- [ ] `curl -sI https://www.theimis.com/dashboard.html` — `Cache-Control` no-store (or fresh body after deploy).
- [ ] View source / Network: `/imis-browser-polyfill.js?v=1` loads **before** `dashboard-photo-layout.js`.
- [ ] Console: no `global is not defined` after Ctrl+F5 / empty cache hard reload.
- [ ] Dashboard analytics / photo grid renders for enterprise and institution scopes.
- [ ] Admission ribbon still polls (no duplicate network storm when tab backgrounded).
- [ ] Login (`index.html`) and portals load without script errors.

---

## 5. Final summary

| Item | Detail |
|------|--------|
| **Root cause** | Stale cached `dashboard-photo-layout.js` on VPS using Node-style bare `global`; browser has no `global` unless polyfilled. |
| **Fix** | Central sync polyfill in all JS shells + photo-layout `root` + cache-bust `v=209` + targeted SCP hotfix script. |
| **Risk** | Low — additive polyfill, no module/API removal. |
| **Backup** | Run `.\scripts\enterprise-safety-backup.ps1` before deploy when DB/files safety is required. |

---

## 6. Live curl probe (2026-06-02, pre-deploy)

| Check | Result |
|-------|--------|
| `curl -sI https://www.theimis.com/dashboard.html` | **200 OK** (nginx/1.24.0) |
| Body grep | **No** `/imis-browser-polyfill.js` — VPS still on old bundle |
| Live scripts | `dashboard.js?v=208`, `dashboard-photo-layout.js?v=205` (local hotfix uses `v=209`) |
| Polyfill URL | Not on live until `hotfix-public-to-vps.ps1` runs |

**Conclusion:** Production confirms stale assets; SCP hotfix + `docker compose restart nginx app` required.

### Backup script

`.\scripts\enterprise-safety-backup.ps1` **skipped** — PowerShell parse error (encoding at line 32). Fix script encoding or back up manually before deploy.
