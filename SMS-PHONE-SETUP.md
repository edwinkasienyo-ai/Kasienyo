# SMS Gateway phone setup — IMIS (+254725757767)

The **SMS Gateway for Android** app is **not on Google Play Store**. Install the official APK from GitHub.

## 1. Download the app

Open this link **on the Android phone** (Safaricom SIM **+254725757767**):

**https://github.com/capcom6/android-sms-gateway/releases/latest**

Download **`app-release.apk`** (or the universal APK from Assets).

If Chrome blocks the download: tap **Download anyway**, then allow **Install unknown apps** for your browser or Files app.

## 2. Permissions

After install, grant:

- **SMS** — send and receive (required)
- **Phone** — if prompted for SIM selection
- **Battery** — disable optimization for this app (keeps relay online)
- **Notifications** — allow (shows persistent status when using SSE)

## 3. Connect to IMIS private relay (HTTPS)

1. Open **SMS Gateway** app  
2. Go to **Settings** → **Cloud Server**  
3. Enter:

| Field | Value |
|-------|--------|
| **API URL** | `https://www.theimis.com/sms-relay/api/mobile/v1` |
| **Private Token** | `imis-a262f378367cd8a80010ac28fbb1c3be1e6c2abcf37f2ea5` |

4. Go to **Home**  
5. Turn **Cloud Server** ON  
6. Tap **Offline** → wait until it shows **Online** (may take 30–60 seconds)

Credentials appear automatically in **Settings → Cloud Server**:

- **Username** (e.g. `A1B2C3`)
- **Password**
- **Device ID**

## 4. Finish on VPS

SSH to the server and edit `/var/www/imis/.env`:

```env
COMMS_SMS_API_USER=paste_username_here
COMMS_SMS_API_PASSWORD=paste_password_here
COMMS_SMS_DEVICE_ID=paste_device_id_here
```

Then restart:

```bash
pm2 restart imis
```

## 5. Test from VPS

```bash
# Relay health
curl -sfk https://www.theimis.com/sms-relay/health

# Send test SMS (replace USER/PASS with app credentials)
curl -sf -u 'USER:PASS' -H 'Content-Type: application/json' \
  -d '{"phoneNumbers":["+2547XXXXXXXX"],"textMessage":{"text":"IMIS relay test"}}' \
  http://127.0.0.1:8081/api/3rdparty/v1/messages
```

In IMIS dashboard: **Communication Center** → **Providers** → **Test SMS**.

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Cannot find app on Play Store | Normal — use GitHub APK link above |
| Connection failed / Offline | Check API URL ends with `/api/mobile/v1`; token must match VPS |
| HTTP not allowed | App requires **HTTPS** — use `https://www.theimis.com/...` |
| Relay container down | On VPS: `docker logs sms-gateway` and `bash /var/www/imis/deploy/setup-sms-relay-vps.sh` |
| SMS not sending from IMIS | Set `COMMS_SMS_API_*` in `.env` after phone is **Online** |

## Official docs

- App: https://docs.sms-gate.app/
- Private server: https://docs.sms-gate.app/getting-started/private-server/
