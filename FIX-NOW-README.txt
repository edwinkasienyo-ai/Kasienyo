IMIS VPS FIX — get port 80 serving again
=========================================
VPS: 46.202.135.220   App path: /var/www/imis

Your VPS has docker-compose.prod.yml but nothing on port 80 until Docker nginx starts.
Host nginx and PM2 should stay OFF — Docker owns port 80.


PATH 1 — Windows (easiest)
--------------------------
1. Open this project folder in File Explorer.
2. Double-click:  RUN-DEPLOY.bat
   (Bypasses PowerShell execution policy; no need to type .\UPLOAD-AND-DEPLOY.ps1)
3. Enter VPS root password when scp/ssh prompts.
4. Wait ~2–5 minutes for upload, build, and health check.
5. Open: http://46.202.135.220/api/health

Alternative: Right-click RUN-DEPLOY.ps1 → Run with PowerShell


PATH 2 — VPS only (if Windows upload fails)
-------------------------------------------
Use Hostinger web terminal as root.

Option A — paste bootstrap (recommended):
1. Open PASTE-ON-VPS.sh from this project in Notepad.
2. Copy the ENTIRE file contents.
3. On VPS, paste into terminal (or: nano /var/www/imis/PASTE-ON-VPS.sh, paste, save).
4. Run:
     cd /var/www/imis
     bash PASTE-ON-VPS.sh

Option B — if VPS-FIX-NOW.sh already uploaded:
     cd /var/www/imis
     chmod +x VPS-FIX-NOW.sh
     bash VPS-FIX-NOW.sh

Option C — copy deploy/REMOTE-FIX-INLINE.sh to VPS and run:
     cd /var/www/imis
     bash deploy/REMOTE-FIX-INLINE.sh


What the fix script does
------------------------
- cd /var/www/imis
- Stop/disable host nginx (already stopped on your VPS)
- docker compose -f docker-compose.prod.yml down   (NO -v — keeps DB)
- Create/patch .env from .env.docker.example (openssl secrets)
- docker compose up -d --build
- Wait, show docker ps, curl http://127.0.0.1/api/health


Files that must exist on VPS
----------------------------
/var/www/imis/docker-compose.prod.yml
/var/www/imis/deploy/nginx-docker.conf
/var/www/imis/.env.docker.example   (or existing .env)
/var/www/imis/VPS-FIX-NOW.sh        (created by upload or PASTE-ON-VPS.sh)


Verify success
--------------
  docker ps
  curl http://127.0.0.1/api/health
  curl http://46.202.135.220/api/health

Browser: http://46.202.135.220/


If health check fails
---------------------
  docker logs imis_app --tail 80
  docker logs imis_nginx --tail 30
  docker compose -f docker-compose.prod.yml ps
