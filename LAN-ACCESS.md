# LAN access (development only)

Use this when you want phones or tablets on the **same Wi‑Fi** to open IMIS while Node runs on your PC.

Production deployments must **not** rely on these settings.

## Quick start (port 5080)

1. Ensure `.env` contains:

```env
NODE_ENV=development
PORT=5080
HOST=0.0.0.0
DEV_CORS_FLEXIBLE=true
FRONTEND_ORIGIN=http://localhost:5080
```

2. Allow firewall (PowerShell **as Administrator**):

```powershell
.\ENABLE-LAN-5080.ps1
```

3. Start the server:

```powershell
npm start
```

4. On your PC, open:

```text
http://localhost:5080/mobile-connect.html
```

This page shows your **LAN URL** and a **QR code** to scan from your phone.

5. On the phone (same Wi‑Fi), open the LAN URL — **not** `localhost`.

## Same layout on all devices

On **phones and tablets only**, IMIS switches to desktop parity mode:

- Fixed desktop width (1366px) — same sidebar, header, and module layout as laptop
- Pinch to zoom or scroll horizontally on smaller screens

**Laptop and desktop are unchanged** — normal responsive viewport (`width=device-width`).

## Install as app (PWA)

After opening IMIS in Chrome/Edge on mobile or desktop:

- **Android:** Menu → **Install app** or **Add to Home screen**
- **iPhone/iPad:** Share → **Add to Home Screen**

Or use the **Install IMIS App** banner on the dashboard when the browser supports it.

Files: `public/site.webmanifest`, `public/sw.js`, `public/pwa-register.js`

## Find your PC IP (Windows)

```powershell
ipconfig
```

Use the **IPv4 Address** on your active adapter (often `192.168.x.x`).

## Troubleshooting

| Symptom | Check |
|--------|--------|
| Connection refused | Server running? `HOST=0.0.0.0`? Firewall rule for **5080**? |
| Page loads but API/login fails | `DEV_CORS_FLEXIBLE=true`; hard refresh on phone |
| Works on PC, not phone | Guest Wi‑Fi isolation — use same SSID, not guest network |
| Layout looks “mobile stacked” | Hard refresh; ensure `imis-desktop-parity.css` loads (cache v342) |

## Security

- `DEV_CORS_FLEXIBLE` and `HOST=0.0.0.0` are for **local development** only.
- In production, use HTTPS behind nginx and strict CORS.
