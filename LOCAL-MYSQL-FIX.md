# Fix `npm start` — MySQL connection (Windows)

## What went wrong

| Port | Symptom | Cause |
|------|---------|--------|
| **3307** | `ECONNREFUSED` | Docker MySQL not running (`imis_mysql` container down) |
| **3306** | `Access denied for user 'imis_app'` | `.env` used `imis_app`, but local MySQL only has `root` |
| **3306** | `Access denied for user 'root' (using password: YES)` | `.env` had a password; local `root` uses **no password** |
| **3307** | `Access denied for user 'root'@'172.18.0.1' (using password: YES)` | Docker volume was created with a **different** root password than `DB_PASS` in `.env` |
| **3306** | `Unknown database 'iims_school_system'` | Database not created yet — run `npm run db:import` |

## Quick fix (copy-paste PowerShell)

Run in **PowerShell** from the project folder:

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"

# 1) Use local MySQL (already on port 3306 on your machine)
#    Edit .env — set these lines (do not commit .env to Git):
#    DB_HOST=127.0.0.1
#    DB_PORT=3306
#    DB_USER=root
#    DB_PASS=
#    DB_NAME=iims_school_system

# 2) Test connection (no password printed)
npm run test:mysql

# 3) First-time only: create all tables
npm run db:import

# 4) Start the app
npm start
```

Open: http://localhost:5002

## Option B — Docker MySQL (port 3307)

Use this when Docker Desktop is healthy.

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"

# Start Docker Desktop from the Start menu first, wait until it says "Running"

docker compose up -d mysql
docker compose ps

# In .env set:
#   DB_PORT=3307
#   DB_USER=root
#   DB_PASS=<same value as MYSQL_ROOT_PASSWORD in docker-compose — your existing DB_PASS if you set one>

node scripts/test-mysql-connection.js
npm start
```

If `docker compose` returns **500 Internal Server Error**:

1. Quit Docker Desktop completely (system tray → Quit).
2. Start **Docker Desktop** again and wait 1–2 minutes.
3. **Settings → General →** enable **Use the WSL 2 based engine** (if available).
4. Retry `docker compose up -d mysql`.

## THE-IMIS mount warning (optional)

If you see: `THE_IMIS_PUBLIC is set but directory not found`:

```powershell
# In .env, point to your THE-IMIS public folder, for example:
# THE_IMIS_PUBLIC=C:\Users\PSC-0013\Desktop\THE-IMIS\public
```

Or place `THE-IMIS` next to `BASIC EDUCATION` so auto-discovery works.

## Do not use `imis_app` locally unless created

`imis_app` is for **production Docker** (`docker-compose.prod.yml`). Local Docker `docker-compose.yml` only creates **root** + database. Using `DB_USER=imis_app` on localhost causes dashboard/auth errors.

## Verify

```powershell
npm run test:mysql
# Expected: OK MySQL 127.0.0.1:3306 user=root database=iims_school_system
```
