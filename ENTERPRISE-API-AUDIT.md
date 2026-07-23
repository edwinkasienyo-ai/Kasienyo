# Enterprise API Audit — rev132

## Endpoint inventory (key)

| Group | Count | Auth |
|-------|-------|------|
| Dashboard | 1 summary | JWT + RBAC |
| Content CMS | 3 | JWT + curriculum-management |
| System config | 8+ | SSD only |
| Examinations | 40+ | Module keys |

## Rate limiting (rev121)

- Login: 5r/s nginx + app limiter
- API: 30r/s nginx zone `imis_api`
- OTP verify: dedicated limiter

## Caching

| Key | TTL |
|-----|-----|
| dashboard-summary | 30s |
| registrar-options | 60s |
| template-preview | 120s |

## Gaps / fixed

- ✅ Duplicate dashboard fetches on client reduced
- ⚠️ Some exam routes still accept legacy parent module keys (documented migration)
