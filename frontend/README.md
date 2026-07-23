# Frontend (THE-IMIS)

**Stack:** Vanilla JS dashboards + HTML portals (Vite/React optional future layer).

| Path | Role |
|------|------|
| `public/` | **Current** UI root (served at `/`) |
| `frontend/public/` | **Optional** future UI root — auto-used when `index.html` exists here |

The server resolves the public directory via `config/paths.js`:

1. `frontend/public/` if present  
2. else `public/` (default)

**Optional junction (Windows)** — point `frontend/public` at root `public` without copying files:

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
cmd /c mklink /J frontend\public public
```

**Local test:** http://localhost:5002/

UI modules: `public/modules/examinations/`, `public/dashboard.js`, `public/enterprise-shell.css`
