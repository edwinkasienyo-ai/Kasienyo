# Start IIMS when Docker fails (use Windows MySQL80)

If `docker compose` shows WSL/bootstrap errors and `npm start` fails on port **3307**, use the **local MySQL** service already installed on your PC.

## Quick fix (recommended now)

1. Open `.env` in the project folder.
2. Set:

```env
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASS=<your Windows MySQL root password>
DB_NAME=iims_school_system
```

3. Do **not** use `DB_USER=imis_app` on port 3306 unless you created that user in MySQL80 yourself.

4. Create the database (MySQL Command Line Client or Workbench as root):

```sql
CREATE DATABASE IF NOT EXISTS iims_school_system
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

5. Import schema once (PowerShell, adjust path to `mysql.exe` if needed):

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
& "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u root -p iims_school_system < sql\schema.sql
```

6. Start the app:

```powershell
npm start
```

---

## Fix Docker Desktop (for port 3307 later)

When Docker works again:

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
docker compose up -d mysql
```

Then in `.env`:

```env
DB_PORT=3307
DB_USER=root
DB_PASS=<same value as DB_PASS in .env used for MYSQL_ROOT_PASSWORD in compose>
```

**Docker recovery steps if engine returns 500:**

1. Quit Docker Desktop (system tray → Quit).
2. PowerShell (Admin): `wsl --shutdown`
3. Start **Docker Desktop** again (Run as administrator once).
4. **Settings → General** → ensure “Use the WSL 2 based engine” is on.
5. **Settings → Resources → WSL Integration** → enable your distro.
6. If still broken: Docker Desktop → **Troubleshoot** → **Restart** or **Reset to factory defaults** (containers are recreated; volume `imis_mysql_data` may reset).

---

## Why you saw the error

| Port | What happened |
|------|----------------|
| **3307** | Docker MySQL not running → `ECONNREFUSED` |
| **3306** | MySQL80 is running, but `.env` had `imis_app` → **Access denied** |

The WSL log (`wsl-cross-distro`, `backend.sock`) is a **Docker Desktop** issue, not a bug in this Node project.

---

## THE-IMIS warning (optional)

Safe to ignore for local dashboard testing. To mount enterprise UI, set in `.env`:

```env
THE_IMIS_PUBLIC=C:\path\to\THE-IMIS\public
```
