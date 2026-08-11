# Cursor workspace recovery

## Open project

1. Install [Cursor](https://cursor.com)
2. **File → Open Folder** → `C:\Users\PSC-0013\Desktop\BASIC EDUCATION`
3. Or clone from GitHub first (see `../README.md`)

## SSH to VPS (optional terminal in Cursor)

```powershell
ssh -i $env:USERPROFILE\.ssh\id_ed25519_imis root@46.202.135.220
```

## Agent skills (if restored on new PC)

Skills path on original machine:

`C:\Users\PSC-0013\.cursor\skills-cursor\`

Copy that folder to the same path on a new PC to restore Cursor agent skills.

## Useful chat context

- Production URL: https://www.theimis.com/dashboard.html
- Current UI bundle: `rev632-dash-gov-security`
- Deploy script: `RUN-DEPLOY-V632-dash-gov-security.ps1`

## Do not commit

- `.env`, `.env.production` (secrets)
- `uploads/` user files
- `node_modules/`
