# THE-IMIS Enterprise Architecture

**Version:** enterprise-layout-v1  
**Principle:** Separate concerns without breaking URLs, APIs, or UI.

## Stack (actual)

| Layer | Technology | Location |
|-------|------------|----------|
| Frontend | HTML + vanilla JS + CSS | `public/` (optional `frontend/public/`) |
| Backend | Node.js 20 + Express | `src/` + entry `backend/server.js` |
| Database | MySQL 8 | `sql/schema.sql`, `database/schema.sql` |
| Cache / queues | Redis + BullMQ | `src/services/redisService.js`, `queues/` |
| Storage | Local disk (+ S3-ready driver stub) | `storage/uploads/`, legacy `uploads/` |

> The specification mentioned Laravel/React; this codebase uses **Express + vanilla JS**. Folder names match enterprise intent; implementations map 1:1.

## Directory map

```
/frontend          UI (README + optional frontend/public)
/backend           Entry point + migration target for src/
/api               API middleware, registry, future route splits
/services          Enterprise service facades (auth, otp, storage, …)
/storage           uploads, institutions, temp, archives (not in git)
/uploads           Legacy upload root (still read for old files)
/database          Schema reference + import target
/queues            Queue channel registry
/cache             Redis runtime (ephemeral)
/logs              Structured log channels
/backups           DB/upload snapshots
/config            App, security, DB, tenancy, SMS, email
/scripts           Ops, deploy, enterprise-init
/docs              Architecture & runbooks
/modules           Module registry (business map)
/public            Current frontend root (unchanged URLs)
/src               Current backend implementation
/QuestionBank      Curriculum question files
```

## Request flow (unchanged)

1. Browser → Nginx (production) → `localhost:5002`
2. Express `src/app.js` — same `/api/*` routes
3. `auth` middleware → institution scope
4. Services in `src/services/*` (via `/services/*` facades)

## Multi-tenant uploads

- Filenames: `inst-{institutionId}-…` (unchanged)
- Primary write path: `storage/uploads/`
- Reads also check legacy `uploads/`
- Future: per-institution subfolders under `storage/institutions/{id}/`

## Configuration

Load from `config/index.js`:

```javascript
const config = require("./config");
config.paths.ensureEnterpriseLayout();
```

Environment overrides: `UPLOAD_ROOT`, `LOG_ROOT`, `BACKUP_DIR`, `REDIS_URL`.

## Local development

```bash
npm run enterprise:init
npm start
```

Open http://localhost:5002/

## Migration roadmap (non-breaking)

1. ✅ Paths + storage service + config split  
2. ⏳ Extract route groups into `api/private/routes/*.js`  
3. ⏳ Move `src/services` → `backend/services` with re-exports  
4. ⏳ Optional `frontend/public` junction  
5. ⏳ PM2 multi-process workers per `queues/registry.js`

## Related docs

- [MODULE-MAP.md](./MODULE-MAP.md)
- [API-MAP.md](./API-MAP.md)
- [DEPLOYMENT-STRUCTURE.md](./DEPLOYMENT-STRUCTURE.md)
- [SCALING.md](./SCALING.md)
- [ROLLBACK.md](./ROLLBACK.md)
