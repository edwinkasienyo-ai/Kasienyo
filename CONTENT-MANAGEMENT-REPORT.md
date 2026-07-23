# Content Management Report — rev132 Foundation

**Status:** Foundation delivered (not full CMS)

## Delivered

| Item | Path |
|------|------|
| DB table | `curriculum_content` via `ensureRev132Indexes()` |
| APIs | `GET /api/content-management/list`, `POST /api/content-management/upload`, `PATCH /api/content-management/:id/publish` |
| UI hub | `public/modules/content-management/hub.js` |
| Sidebar | Curriculum Management under Academic |
| Module key | `curriculum-management` in `moduleKeys.js` |

## Sub-modules (UI tabs)

1. Strands  
2. Sub-Strands  
3. Notes Repository  
4. Academic Content Library  
5. CBC Resource Hub  

Drag-drop upload stub wired to upload API (draft status).

## Roadmap (post-rev132)

- [ ] Version diff + approval workflow (draft → review → published)
- [ ] Full-text search across notes repository
- [ ] Institution-scoped vs national CBC resource packs
- [ ] Bulk import (ZIP / Excel mapping)
- [ ] Integration with exam generation notes bank
- [ ] CDN/object storage for large media (S3-compatible)
- [ ] RBAC per sub-module tab
