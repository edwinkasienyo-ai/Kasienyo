# Laragon + IMIS — see changes immediately

## Why rev updates but the exam screen looks unchanged

The footer build stamp comes from **dashboard.js**. Most exam layout (gold panels, strand columns, icon row) comes from **enterprise-shell.css**.

If `dashboard.html` still loads `enterprise-shell.css?v=176` while `dashboard.js?v=179`, the browser keeps **old CSS** even when the rev label is new.

**Fix:** keep all `?v=` numbers in `public/dashboard.html` in sync (now **179**). After any UI change, bump **every** `?v=` on that page together.

---

## Recommended setup (Laragon only — no Docker MySQL)

Use **one** MySQL server to avoid port/password confusion.

### 1. Laragon

1. Open **Laragon** → **Start All**
2. Confirm **MySQL** is green (port **3306**)
3. Laragon default: user `root`, password **empty** (or whatever you set in Laragon)

### 2. Stop Docker MySQL (optional but recommended)

If Docker MySQL is still running, it steals port **3307** and confuses `.env`:

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
docker compose stop mysql
```

You can keep **Docker Desktop** for Redis later; IMIS does not need Docker MySQL when Laragon is running.

### 3. `.env` (project folder)

```env
NODE_ENV=development
PORT=5002
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASS=
DB_NAME=iims_school_system
```

If Laragon MySQL has a password, set `DB_PASS=` to that value only.

### 4. Create database and tables (first time)

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
npm run test:mysql
npm run db:import
```

### 5. Run the app for fast refresh

**Option A — auto-restart when server code changes:**

```powershell
npm run dev
```

**Option B — manual restart:**

```powershell
npm start
```

After changing **only** `public/dashboard.js` or CSS, restart is **not** required — only refresh the browser.

After changing **src/app.js** or **src/server.js**, restart the Node process (or use `npm run dev`).

### 6. Browser — always hard refresh on dashboard

- Open: http://localhost:5002/dashboard.html  
- Press **Ctrl+Shift+R** (or Ctrl+F5)  
- Confirm footer shows: `rev179-exam-generation-v2`  
- Confirm Network tab loads `dashboard.js?v=179` and `enterprise-shell.css?v=179`

### 7. Clear service worker (once, if UI still stuck)

1. F12 → **Application** → **Service Workers** → **Unregister**  
2. **Application** → **Storage** → **Clear site data** for localhost:5002  
3. Hard refresh again  

---

## Do not run two copies of the app

| Mistake | Result |
|--------|--------|
| `npm start` in project folder **and** Docker `imis_app` on 5002 | Old container serves old files |
| Edit code but open old URL / bookmark | Wrong build |
| Only bump `dashboard.js?v=` | CSS changes invisible |

Always use: **http://localhost:5002** from the terminal where you ran `npm start` or `npm run dev`.

---

## Quick checklist when “nothing reflects”

1. `npm run test:mysql` → **OK** on 3306  
2. Only **one** terminal running Node on port 5002  
3. `docker compose stop mysql` (if you use Laragon)  
4. All asset `?v=` in `dashboard.html` match (179)  
5. Ctrl+Shift+R on dashboard  
6. Footer + Network tab show same rev and v=179 for JS **and** CSS  

---

## When you change UI code next time

1. Edit files under `public/` and/or `src/`  
2. Bump **all** query strings in `public/dashboard.html` (e.g. `?v=180`)  
3. Optionally set `IIMS_BUILD_STAMP=rev180-...` in `.env`  
4. Restart Node if you changed `src/`  
5. Hard refresh browser  
