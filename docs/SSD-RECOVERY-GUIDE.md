# SSD Recovery Guide — THE-IMIS (Edwin Onyango)

Use this if your laptop SSD fails and you set up a new drive.

## What is backed up where

| Item | Location | How to restore |
|------|----------|----------------|
| **Application code** | GitHub `https://github.com/edwinkasienyo-ai/Kasienyo.git` | `git clone` + checkout branch |
| **Cursor AI chats** | Cursor cloud (account login) | Sign in with **edwinoyango52@mwalimu.tsc.go.ke** |
| **Local Cursor transcripts** | `%USERPROFILE%\.cursor\projects\` | Copy folder to external disk **now** |
| **Database (production)** | Hostinger VPS `46.202.135.220` | Already on server — not on SSD |
| **Secrets (.env)** | Local only (gitignored) | Keep a copy on external disk separately |

## Before SSD dies — copy to external hard disk NOW

1. **Entire project folder** (optional but safest):
   ```
   C:\Users\PSC-0013\Desktop\BASIC EDUCATION
   ```

2. **Cursor chat history** (important for conversation continuity):
   ```
   C:\Users\PSC-0013\.cursor\
   ```

3. **SSH key** (for VPS deploy without password):
   ```
   C:\Users\PSC-0013\.ssh\id_ed25519_imis
   C:\Users\PSC-0013\.ssh\id_rsa
   ```

4. **Local `.env`** (passwords, DB, JWT — never commit to git):
   ```
   C:\Users\PSC-0013\Desktop\BASIC EDUCATION\.env
   ```

5. **MySQL local dump** (if you use local DB):
   ```powershell
   mysqldump -u root -p imis_db > D:\BACKUP\imis-local-db.sql
   ```

## New SSD — restore in order

### 1. Install software
- Git for Windows
- Node.js LTS (v20+)
- Cursor IDE
- MySQL (if local dev)

### 2. Clone code from GitHub
```powershell
cd C:\Users\PSC-0013\Desktop
git clone https://github.com/edwinkasienyo-ai/Kasienyo.git "BASIC EDUCATION"
cd "BASIC EDUCATION"
git checkout feature/ocr-marksheet-upload
npm install
```

### 3. Restore secrets
Copy `.env` from external backup into project root.

Set SSD username in `.env`:
```env
SUPER_SYSTEM_DEVELOPER_USERNAMES=ANYAMA254
PRIMARY_SUPER_SYSTEM_DEVELOPER_USERNAME=ANYAMA254
SYSTEM_DEVELOPER_USERNAME=ANYAMA254
```

### 4. Restore Cursor
- Install Cursor
- Sign in with **edwinoyango52@mwalimu.tsc.go.ke**
- Copy back `%USERPROFILE%\.cursor\` from external disk if you saved it

### 5. Restore SSH key
Copy `id_ed25519_imis` to `%USERPROFILE%\.ssh\` and set permissions.

### 6. Start locally
```powershell
npm run dev:sync-assets
npm start
```

### 7. Deploy to production (when ready)
```powershell
.\RUN-DEPLOY-V639-dash-cache-unblock.ps1
```

## Current release stamp
- **rev639-dash-cache-unblock**
- Branch: `feature/ocr-marksheet-upload`
- VPS: `root@46.202.135.220` / `www.theimis.com`

## Production is independent of your SSD
The live site runs on Hostinger VPS. Deploying rev639 updates production even if your laptop SSD fails afterward — as long as git push succeeded first.
