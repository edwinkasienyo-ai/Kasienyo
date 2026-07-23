# SEO & Discoverability — Final Report (rev305)

Generated: 2026-06-14

## Operational in codebase

### Security services
| Component | Status | Location |
|-----------|--------|----------|
| Column encryption (AES-256-GCM) | Active | `src/services/columnEncryptionService.js` — wired on learner/staff CRUD read/write |
| Record version history | Active | `src/services/recordVersionService.js` — PUT on learners, staff profiles, finance tables, user status |
| Soft delete + recycle bin | Active | `src/services/softDeleteService.js` — assignments, procurement, finance DELETE routes |
| Threat monitor EXPORT_SPIKE + auto-freeze | Active | `src/services/threatMonitorService.js` — realtime hook in `auditLog()` |
| Tiered backups + WORM manifests | Active | `src/services/backupService.js` — hourly/daily/weekly/monthly via `scheduleTieredBackups()` |
| MFA enforcement + device trust | Active | `src/services/mfaEnforcementService.js` — login flow + `/api/security/mfa/*` routes |
| Security Emergency UI | Extended | Encryption, backup tiers, MFA table, device trust, auto-freeze |
| SEO Discoverability API + Hub | Active | `routes/seo-discoverability.js`, dashboard submodule under Control Center |

### Public SEO assets
- `public/index.html` — canonical, JSON-LD (WebSite, Organization, EducationalOrganization, SearchAction), GSC/Bing verification placeholders
- `public/robots.txt` — sitemap references preserved
- `public/sitemap.xml` — regeneratable via API
- `public/opensearch.xml`, `public/site.webmanifest` — present

### Cache bust
- Dashboard assets bumped to **v305** in `dashboard.html`

---

## External infrastructure required

### DNS & hosting
1. **A record** for `theimis.com` → production server IP
2. **CNAME** (or A) for `www.theimis.com` → same host or CDN
3. Allow 24–72 hours for DNS propagation (audit API will show health once live)

### TLS
4. Valid SSL certificate on both apex and www (Let's Encrypt or host panel)

### Search engines
5. **Google Search Console** — add property `https://www.theimis.com`, set `GOOGLE_SITE_VERIFICATION` in `.env`, run `POST /api/seo/actions/regenerate-metadata`
6. **Bing Webmaster Tools** — set `BING_SITE_VERIFICATION`, verify meta tag
7. Submit sitemap: `https://www.theimis.com/sitemap.xml` in both consoles
8. **Indexing timeline**: typically 2–6 weeks after DNS + SSL + verification are complete

### Encryption distinction
| Layer | What IMIS provides | What requires external setup |
|-------|-------------------|------------------------------|
| **App-layer** | AES-256-GCM via `FIELD_ENCRYPTION_KEY` or JWT-derived key on PII columns | Set `FIELD_ENCRYPTION_KEY` (64 hex chars) in production `.env` |
| **MySQL TDE** | Not implemented in app | Enable Transparent Data Encryption at MySQL/infra level for disk-at-rest |

### Backups & cloud
| Item | In-app | External |
|------|--------|----------|
| Local tiered backups | Yes — `backups/` with WORM JSON manifests + sha256 | Ensure disk space & off-site copy |
| S3 sync | Stub logs readiness when `BACKUP_S3_BUCKET` set | AWS credentials, bucket, optional `BACKUP_S3_OBJECT_LOCK=true` |

---

## Quick verification checklist

```bash
node -c src/services/columnEncryptionService.js
node -c src/services/recordVersionService.js
node -c src/services/softDeleteService.js
node -c src/services/mfaEnforcementService.js
node -c src/services/threatMonitorService.js
node -c src/services/backupService.js
node -c routes/seo-discoverability.js
node -c routes/security-emergency.js
node -c routes/assignments.js
```

After server start:
- `GET /api/security/emergency/dashboard` — encryption, tiers, MFA, auto-freeze
- `GET /api/seo/dashboard` — SEO KPIs
- `POST /api/seo/actions/run-full-audit` — saves `data/seo-audit-latest.json`

---

## Notes

- API 404 handler remains at end of `src/app.js`
- Existing SEO configs in `index.html`, `robots.txt`, and `sitemap.xml` were preserved; new schema blocks and verification tags were added alongside them
- Parent/guardian data lives on learner records; soft delete for parent slots uses learner recycle-bin restore path
