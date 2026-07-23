Authenticated institution APIs — default `/api/*` routes (see `src/app.js`).

## Migration scaffold (`routes/`)

| File | Planned mount |
|------|----------------|
| `routes/admission.routes.js` | `/api/admission` |
| `routes/examinations.routes.js` | `/api/academic` |

Extract routes in small PRs without changing behaviour; wire from `src/app.js` when ready.
