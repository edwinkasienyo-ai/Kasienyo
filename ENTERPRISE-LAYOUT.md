# Enterprise layout — quick start (localhost first)

## What changed

THE-IMIS now has an **enterprise folder structure** while keeping:

- Same URLs (`/`, `/dashboard.html`, `/api/*`)
- Same login, OTP, permissions, dashboards
- Same upload URL format (`/api/secure-uploads/...`)
- UI files still in `public/` (optional future: `frontend/public/`)

**Backend is Node.js + Express** (not Laravel). **Frontend is vanilla JS** (not React/Vite yet). Folder names match your enterprise spec.

## Run locally (required before deploy)

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
npm run enterprise:init
npm start
```

Open http://localhost:5002/

## New top-level folders

| Folder | Purpose |
|--------|---------|
| `config/` | app, security, database, tenancy, sms, email |
| `services/` | auth, otp, storage, logging, backup facades |
| `api/` | middleware + API registry |
| `storage/` | uploads, institutions, temp (runtime) |
| `logs/` | system, audit, api, security channels |
| `queues/` | sms, email, otp queue registry |
| `modules/` | business module map |
| `backend/` | alternate entry `backend/server.js` |
| `frontend/` | UI migration target (README) |
| `database/` | schema copy |
| `docs/` | ARCHITECTURE, API-MAP, SCALING, ROLLBACK |

## Uploads

- **Writes:** `storage/uploads/` (primary)
- **Reads:** also checks legacy `uploads/` for old files
- Override: `UPLOAD_ROOT` in `.env`

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — full map
- [docs/MODULE-MAP.md](docs/MODULE-MAP.md)
- [docs/API-MAP.md](docs/API-MAP.md)

## Deploy later

Only after localhost tests pass. See [THE-IMIS-FULL-REPLACEMENT-DEPLOY.md](THE-IMIS-FULL-REPLACEMENT-DEPLOY.md).
