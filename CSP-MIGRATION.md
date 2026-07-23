# CSP Migration — rev121 (remove unsafe-inline)

## Production policy

When `NODE_ENV=production` and `ENABLE_CSP=true` (default in production), Helmet applies **nonce-based CSP** in `src/app.js`:

- `script-src`: `'self'`, `'nonce-{random}'`, `'strict-dynamic'`
- `style-src`: `'self'`, `cdnjs.cloudflare.com`, `'nonce-{random}'`
- **No `unsafe-inline`** in production

Nonces are generated per request via `res.locals.cspNonce`.

## Frontend status

| Page | Inline scripts | Inline styles | Notes |
|------|----------------|---------------|-------|
| `index.html` | None | None | External `main.js` |
| `dashboard.html` | None | None | External `dashboard.js`, deferred modules |
| Portals | None | None | External JS/CSS |
| `hub.js` template modal | N/A (runtime) | Injected `<style>` in hub DOM | Scoped to module panel; not in `<head>` CSP script/style tags |

## Remaining work (optional)

1. Move hub.js preview modal CSS to `public/modules/template-management/hub.css` and link from dashboard when module loads.
2. If adding inline bootstraps, inject nonce: `<script nonce="<%= nonce %>">` via server-rendered HTML or meta tag from `/api/build-info`.
3. Audit third-party CDNs — only `cdnjs.cloudflare.com` allowed for fonts/styles.

## Dev vs prod

| Env | CSP |
|-----|-----|
| Development | `ENABLE_CSP=false` (default) — easier debugging |
| Production | `ENABLE_CSP=true` — nonce strict |

## Test

```bash
curl -I https://www.theimis.com/ | grep -i content-security-policy
```

Expect `script-src 'self' 'nonce-...' 'strict-dynamic'` without `unsafe-inline`.
