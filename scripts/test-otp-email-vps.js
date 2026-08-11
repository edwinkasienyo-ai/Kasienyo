#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { getEmailMessagingHealth, sendTransactionalEmail, emailChannelReady } = require("../src/services/otpService");

async function main() {
  const health = getEmailMessagingHealth();
  console.log("Email health:", JSON.stringify(health, null, 2));
  if (!emailChannelReady()) {
    console.error("FAIL: Email channel not ready. Set SENDGRID_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS in .env");
    process.exit(1);
  }
  const to = process.argv[2] || process.env.OTP_TEST_EMAIL || process.env.SMTP_USER;
  if (!to) {
    console.error("Usage: node scripts/test-otp-email-vps.js you@example.com");
    process.exit(1);
  }
  await sendTransactionalEmail({
    to,
    subject: "THE-IMIS OTP email test",
    text: "If you received this, SMTP/SendGrid is working for OTP delivery.",
    preheader: "OTP email test"
  });
  console.log("OK: test email sent to", to);
}

main().catch((err) => {
  console.error("FAIL:", err.message || err);
  process.exit(1);
});
