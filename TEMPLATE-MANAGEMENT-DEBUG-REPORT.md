# Template Management Debug Report — rev121

**Build:** `dash-bundle-rev121-launch-ready` / `ui-deploy-rev121-launch-ready`  
**Symptom (rev120):** Governance → Templates → System Templates showed *"Template management module failed to load. Hard refresh (Ctrl+F5)."*

---

## Root cause

**JavaScript syntax error in `public/modules/template-management/hub.js`** — a bad merge corrupted `setStatus` and `loadTemplates` inside `renderDynamicTemplateHub`:

- Orphaned code block after `loadTemplatePreview` (lines 237–243)
- `setStatus` body replaced with async `loadTemplates` logic
- `loadTemplates` function never declared

The IIFE failed to parse, so **`window.renderDynamicTemplateHub` was never registered**. `dashboard.js` checked for the function, found it missing, and showed the hard-fail message.

This is the same class of bug as Live Config rev117/118 (hub load order / undefined window exports), but rev120's primary failure was the **parse error**, not load order alone.

---

## Fixes (rev121)

| Area | Change |
|------|--------|
| `hub.js` | Restored `setStatus` + `loadTemplates`; added bootstrap retry (3×), loading spinner, error panel with Retry |
| `hub.js` | `apiRequestWithRetry` for preview and list calls |
| `hub.js` | Export `renderTemplateManagementHub` alias |
| `dashboard.js` | `renderSystemTemplatesHub` uses `ensureTemplateHubLoaded()` + retry UI (matches Live Config pattern) |
| `dashboard.js` | Lazy script URL bumped to `hub.js?v=121` |
| `dashboard.html` | Script order: `dashboard.js` then `hub.js` (defer) |

---

## Verification

1. Hard refresh dashboard (Ctrl+F5) — bundle `dash-bundle-rev121-launch-ready`
2. Login as Super System Developer
3. Sidebar → **Governance → Templates → System Templates**
4. Expect tabs: **Upload**, **Active Templates**, **Version History**, **Sandbox Test**, **Exam Layout Samples**
5. Network: `GET /api/templates` → **200** with `{ rows: [...] }`
6. Preview button → modal with iframe `srcdoc` or PDF blob

```bash
curl -s -o /dev/null -w "%{http_code}" -H "Authorization: Bearer $TOKEN" http://localhost:5002/api/templates
# Expect 200
```

---

## API routes (confirmed)

Registered in `src/app.js` **before** static catch-all:

- `GET /api/templates`
- `GET /api/templates/:id/preview`
- `POST /api/templates/upload`
- (full set through sandbox/test)

Table `document_templates` created in `src/server.js` migrations.

---

## Preview modal (rev120 intact)

- Loading spinner `#tmplPreviewLoading`
- Error panel `#tmplPreviewError`
- Refresh / Fullscreen / Close controls
- PDF via blob URL; HTML via `srcdoc`
