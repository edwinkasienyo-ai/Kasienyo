# Security Audit — Hosting Readiness (www.theimis.com)

**Date:** 2026-05-24  
**Build:** rev117-security-multitenant  
**Overall rating:** **High** (production-ready with documented low/medium items)

## Feature ratings

| Feature | Rating | Notes |
|---------|--------|-------|
| JWT auth & session | **High** | Bearer JWT, expiry configurable, auth failure clears client session |
| OTP lockout | **High** | Max attempts, resend cooldown, SSD exempt from login lockout |
| RBAC / module access | **High** | Deny-by-default approval gate; VIEW vs UPDATE grants enforced (rev117) |
| Multitenant isolation | **High** | institution_id on CRUD; 403 cross-tenant |
| SQL injection | **High** | Parameterized queries throughout |
| XSS | **Medium** | `escapeHtml` in dashboard; CSP optional via `ENABLE_CSP` |
| CSRF | **Medium** | Token refresh on 419; enable `IIMS_CSRF_ENABLED=true` in production |
| File upload validation | **High** | MIME allowlists on templates/uploads |
| Rate limiting | **High** | Auth, OTP, account mutation, public write limits |
| Password policies | **High** | Min length, rotation, portal password rules |
| SSD delete protection | **High** | SSD accounts cannot be deleted (403) |
| Audit logs | **High** | `auditLog` on config, deletes, auth events |
| HTTPS readiness | **High** | `FORCE_HTTPS`, HSTS in nginx sample, Let's Encrypt guide |
| Live config (secrets) | **Medium** | Secrets masked in GET; PATCH audited; store DB backups encrypted |

## Gaps addressed in rev117

1. **System Configuration module load failure** — fixed script init order / lazy API binding.
2. **Edit without grant** — backend `enforceModuleMutationAccess` on mutations.
3. **SSD account cap** — max **5 active** Super System Developer accounts at registration.
4. **Teacher Professional submodules** — separate grantable module keys.

## Recommended production checklist

- [ ] Set strong `JWT_SECRET` (64+ random chars)
- [ ] Set `FORCE_HTTPS=true`, terminate TLS at Nginx
- [ ] Enable `IIMS_CSRF_ENABLED=true`
- [ ] Configure SendGrid + Africa's Talking via **Live System Configuration** after deploy
- [ ] Restrict `.env.production` permissions (600)
- [ ] Enable automated backups (`BACKUP_ENABLED=true`)
- [ ] Monitor `audit_logs` and security alerts

## SSD limit

- `SUPER_SYSTEM_DEVELOPER_MAX_ACCOUNTS=5` (default)
- Enforced on `POST /api/users` and developer registration
- Error: *"Super System Developer registration limit reached. Maximum allowed is 5."*
- SSD accounts **cannot be deleted** under any circumstances
