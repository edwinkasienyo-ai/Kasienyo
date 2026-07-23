# API map

**Runtime:** All routes still registered in `src/app.js` (compatibility).

**Logical separation** (`api/registry.js`):

| Surface | Prefix | Auth | Examples |
|---------|--------|------|----------|
| public | `/api/public` | Optional/none | registration meta, health |
| private | `/api` | JWT required | admission, exams, finance |
| admin | `/api/admin` | HoI/Admin | institution settings |
| system | `/api/system` | Super/System Dev | module-health, config |
| mobile | `/api/mobile` | JWT | (reserved) |
| integrations | `/api/integrations` | API keys | (reserved) |

## Middleware (enterprise)

| Middleware | File | Purpose |
|------------|------|---------|
| apiSecurityHeaders | api/middleware/apiSecurity.js | Security headers |
| apiAccessLog | api/middleware/apiSecurity.js | JSON lines → logs/api |
| tenantScope | api/middleware/tenantScope.js | Institution isolation |
| apiVersion | api/middleware/apiVersion.js | `X-API-Version` / query `v` |

## Rate limiting

Existing Redis/memory limiters in `src/app.js` — unchanged paths.

## Versioning

Default `v1`. Clients may send `X-API-Version: v1`.
