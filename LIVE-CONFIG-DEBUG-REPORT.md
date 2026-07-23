# Live Configuration Debug Report — rev118

**Date:** 2026-05-24  
**Symptom:** UI loads but "System configuration module failed to load" appears.

## Root Cause

Multiple compounding issues:

### RC-1: Script load order
`hub.js` was loaded **before** `dashboard.js` in `dashboard.html`. While `renderSystemConfigHub` registers at parse time, any cached/stale `hub.js` or script failure in the chain left `window.renderSystemConfigHub` undefined when the module opened.

### RC-2: No retry or fallback UI
`renderSystemConfigHub` called `/api/system/config` once with no retry. Transient failures or slow `window.request` initialization produced a blank or generic error with no diagnostic detail.

### RC-3: Module loader had no recovery path
`renderSystemConfigModule()` in `dashboard.js` only checked `typeof window.renderSystemConfigHub === "function"` and showed a static error — no dynamic script reload.

## Fixes Applied

| Fix | File |
|-----|------|
| Reordered scripts: `dashboard.js` then `hub.js` | `public/dashboard.html` |
| Cache bust `v=118` on dashboard + hub + CSS | `public/dashboard.html` |
| Bundle ID bump rev118 | `public/dashboard.js`, `src/app.js`, `src/server.js` |
| `apiRequestWithRetry()` — 3 attempts, 600ms backoff | `public/modules/template-management/hub.js` |
| Loading spinner during fetch | `hub.js` — `renderLoadingState()` |
| Graceful error UI with Retry button | `hub.js` — `renderConfigErrorState()` |
| Dynamic hub.js loader fallback | `dashboard.js` — `ensureTemplateHubLoaded()` |
| Backend error logging on GET config | `src/app.js` — `/api/system/config` try/catch |
| Enhanced `/api/health` includes config_service check | `src/app.js` |
| Console registration log | `hub.js` — `[template-hub] Live config + template modules registered` |

## Failure Point → Fix Map

| Failure Point | Root Cause | Fixed In |
|---------------|------------|----------|
| `renderSystemConfigHub` undefined | Script order / cache / load failure | `dashboard.html`, `ensureTemplateHubLoaded()` |
| Failed fetch to `/api/system/config` | No retry | `hub.js` `apiRequestWithRetry()` |
| 404 on config API | Catch-all order (prior fix verified) | Routes remain after all registrations in `app.js` |
| Blank UI on error | No fallback component | `renderConfigErrorState()` |
| No loading indicator | Immediate form render | `renderLoadingState()` |

## Verification Steps

1. Restart: `npm run restart`
2. Hard refresh dashboard: **Ctrl+F5**
3. Confirm Network tab loads:
   - `/dashboard.js?v=118`
   - `/modules/template-management/hub.js?v=118`
4. Open **Live System Configuration** module
5. Console should show: `[template-hub] Live config + template modules registered (rev118).`
6. Form loads with Refresh / Save / **Send Test SMS** buttons
7. `GET /api/system/config` returns JSON `{ items: [...] }` (SSD auth required)

## Health Endpoint (config slice)

```json
{
  "checks": {
    "config_service": { "ok": true }
  }
}
```

If `config_service.ok` is false, check MySQL `system_config` table exists and `systemConfigService.getAllForApi()` logs in server console.

## Files Changed

- `public/dashboard.html`
- `public/dashboard.js`
- `public/modules/template-management/hub.js`
- `src/app.js`
- `src/server.js`
