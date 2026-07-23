# Backend (THE-IMIS)

**Stack:** Node.js 20 + Express (not Laravel — same responsibilities: APIs, auth, queues, business logic).

| Path | Role |
|------|------|
| `backend/server.js` | Enterprise entry (`npm run start:enterprise`) |
| `src/` | Current runtime implementation (routes in `src/app.js`) |
| `src/services/` | Domain services (migrating to `/services` facades) |
| `src/middleware/` | Auth, RBAC, rate limits |
| `src/config/` | DB + constants (migrating to `/config`) |

**Start locally:**

```bash
npm start
# or
npm run start:enterprise
```

Do not delete `src/` until route modules are fully split under `api/` and `backend/src/`.
