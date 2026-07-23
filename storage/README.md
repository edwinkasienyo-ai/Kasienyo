# Storage (runtime data — not application code)

| Path | Purpose |
|------|---------|
| `uploads/` | Primary uploaded files (`inst-*` naming) |
| `institutions/{id}/` | Per-tenant files (future) |
| `students/{id}/` | Learner documents |
| `cache/` | Disk cache fallback |
| `temp/` | Chunk/resumable upload temp |
| `archives/` | Cold storage |
| `backups/` | Local backup copies |

Configure: `UPLOAD_ROOT` in `.env`

Legacy folder `/uploads` at repo root remains readable for older deployments.
