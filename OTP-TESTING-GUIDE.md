# OTP Testing Guide — rev120 (Africa's Talking Sandbox)

---

## 1. Configure sandbox

```env
AT_API_KEY=your_sandbox_api_key
AT_USERNAME=sandbox
AFRICASTALKING_SANDBOX=true
OTP_CHANNEL=sms
OTP_EXPIRY_MINUTES=5
OTP_RESEND_COOLDOWN_SECONDS=60
```

Register your test phone in the [Africa's Talking sandbox dashboard](https://account.africastalking.com/).

---

## 2. Restart server

```bash
npm run restart
```

Confirm build:

```bash
curl http://localhost:5002/api/build-info
```

Expect `ui-deploy-rev120-enterprise-otp-templates`.

---

## 3. Send OTP

```bash
curl -X POST http://localhost:5002/api/otp/send \
  -H "Content-Type: application/json" \
  -d '{"phone":"+2547XXXXXXXX","purpose":"reset","channel":"sms"}'
```

---

## 4. Verify OTP

```bash
curl -X POST http://localhost:5002/api/otp/verify \
  -H "Content-Type: application/json" \
  -d '{"phone":"+2547XXXXXXXX","otp":"123456","purpose":"reset"}'
```

---

## 5. Resend (after cooldown)

```bash
curl -X POST http://localhost:5002/api/otp/resend \
  -H "Content-Type: application/json" \
  -d '{"phone":"+2547XXXXXXXX","purpose":"reset"}'
```

---

## 6. Health check

```bash
curl http://localhost:5002/api/health | jq .checks.otp
```

---

## 7. Portal UI

1. Open `/institution-application.html`
2. Forgot Password → enter mobile → **Send Reset OTP**
3. Use 6-box OTP widget → **Verify**
4. Complete password reset

---

## 8. SSD audit

Login as Super System Developer → `GET /api/otp/audit` or Live Configuration health tab.
