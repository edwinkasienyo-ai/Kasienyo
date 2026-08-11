# Module Development Standard (IMIS)

This document explains how new frontend modules must be added so the dashboard cannot silently regress to a ~7 MB eager-load bundle or grow new 33k-line monoliths.

## Root cause this addresses

Two files drove most of the freezing users experienced:

- `public/dashboard.js` — ~1,548 KB, ~33,686 lines (always eager)
- `public/js/imis-exam-workflow-pipeline.js` — ~1,541 KB, ~32,951 lines (now lazy-loaded in Phase 1, but still huge when opened)

Phase 1 **defers** the exam stack until an exam module is opened. It does **not** shrink those files. Phase 2–4 split work is still required.

---

## Rule 1 — Use the scaffold generator

Every new module or submodule must be created through:

```bash
node scripts/create-module.js --name=<kebab-name> --domain=<domain>
```

This creates:

- `public/js/modules/<domain>/<name>.js` — IIFE + `global.IMIS_*` starter with `mount(container)`
- A registration snippet for **`module-loader.js`** (lazy), not `dashboard.html`

**Never** hand-add a `<script>` tag to `dashboard.html` without architecture review.

### `--core` flag (discouraged)

```bash
node scripts/create-module.js --name=... --domain=... --core
```

Prints a warning. Core/eager modules are exactly how the current monoliths formed. Only auth, nav, and session wiring belong in the eager path.

---

## Rule 2 — Hard size caps (enforced)

Run before every commit:

```bash
npm run check:module-size
npm run check:eager-payload
```

| Path pattern | Line cap |
|---|---|
| `public/js/modules/**/*.js` | **800** |
| `public/js/exam-v2/**/*.js` | **800** |
| `routes/**/*.js` | **1500** (new files; legacy monoliths are frozen) |
| `src/services/**/*.js` | **1500** (new files; legacy monoliths are frozen) |

Legacy oversized files are listed in `scripts/check-module-size.js` — they **cannot grow**; they must shrink when split in Phase 2/4.

Pre-commit hook: `.git/hooks/pre-commit` runs both checks. **Commits fail** if a cap is exceeded.

---

## Rule 3 — Eager vs lazy

| Eager (dashboard.html) | Lazy (`module-loader.js`) |
|---|---|
| Auth token check, nav shell, `openModule()` router | Examination & Academic Engine stack |
| Session, CSRF, shared `request()` | Chart.js (`chart.umd.js`) |
| Module suspension gate | Domain-specific heavy UI |

**Eager JS budget:** 3,600 KB ceiling (~3,404 KB after Phase 1). Adding eager scripts without review fails `check:eager-payload`.

### Lazy-load rollback (emergency)

- URL: `?lazy=0`
- Or: `localStorage.setItem('IMIS_LAZY_MODULES', '0')`

Restores pre–Phase 1 eager loading without redeploy.

---

## Rule 4 — IIFE + global pattern

This codebase does **not** use ES modules in the dashboard shell. Match `public/js/exam-v2/`:

```javascript
(function (global) {
  "use strict";

  function mount(container, options) {
    // render into container
  }

  global.IMIS_MY_MODULE = { mount };
})(typeof window !== "undefined" ? window : globalThis);
```

Wire via `openModule()` trigger IDs in `dashboard.js` and lazy script list in `module-loader.js`.

---

## Rule 5 — Testing checklist for new modules

1. `npm run check:module-size && npm run check:eager-payload`
2. Open the module in browser — confirm lazy scripts load, no console `X is not defined`
3. Open a **non-related** module (e.g. Finance) — confirm exam/chart scripts did **not** load
4. Re-open your module — scripts should be cached (no re-fetch)

---

## Related files

| File | Purpose |
|---|---|
| `scripts/create-module.js` | Scaffold generator |
| `scripts/check-module-size.js` | Line-count gate |
| `scripts/check-eager-payload.js` | Eager bundle budget gate |
| `public/js/module-loader.js` | Lazy-load registry (Phase 1) |
| `reports/dashboard-phase0-inventory.md` | Full Phase 0 audit |
