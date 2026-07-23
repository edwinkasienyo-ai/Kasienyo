#!/usr/bin/env node
"use strict";

/**
 * Checks SMS (Africa's Talking / Twilio) and email (SMTP / SendGrid) configuration.
 * Does not print secret values. Optional live send:
 *   IMIS_TEST_SMS_PHONE=+2547XXXXXXXX IMIS_TEST_EMAIL=you@example.com node scripts/messaging-preflight.js --send
 */

require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });

const smsService = require("../src/services/smsService");
const { getEmailMessagingHealth, emailChannelReady, smsChannelReady } = require("../src/services/otpService");
const { sendTransactionalSms, sendTransactionalEmail } = require("../src/services/otpService");

function keySet(name) {
  const v = String(process.env[name] || "").trim();
  return Boolean(v);
}

function maskKey(name) {
  const v = String(process.env[name] || "").trim();
  if (!v) return "(not set)";
  if (v.length <= 6) return "(set, hidden)";
  return `(set, ${v.length} chars, ends …${v.slice(-4)})`;
}

async function main() {
  const doSend = process.argv.includes("--send");
  console.log("[messaging-preflight] THE-IMIS SMS & email check\n");

  console.log("Environment keys (values hidden):");
  const envRows = [
    ["SMS_PROVIDER", process.env.SMS_PROVIDER || "(unset)"],
    ["SMS_ENABLED", process.env.SMS_ENABLED || "(unset)"],
    ["AT_API_KEY", keySet("AT_API_KEY") || keySet("AFRICASTALKING_API_KEY")],
    ["AT_USERNAME", keySet("AT_USERNAME") || keySet("AFRICASTALKING_USERNAME")],
    ["AT_SENDER_ID", keySet("AT_SENDER_ID") || keySet("SMS_DEFAULT_SENDER")],
    ["AT_FROM", keySet("AT_FROM") || keySet("AFRICASTALKING_FROM")],
    ["AFRICASTALKING_SANDBOX", process.env.AFRICASTALKING_SANDBOX],
    ["TWILIO_ACCOUNT_SID", keySet("TWILIO_ACCOUNT_SID")],
    ["SMTP_HOST", keySet("SMTP_HOST")],
    ["SMTP_USER", keySet("SMTP_USER")],
    ["SMTP_PASS", keySet("SMTP_PASS")],
    ["SENDGRID_API_KEY", keySet("SENDGRID_API_KEY")],
    ["REDIS_URL", keySet("REDIS_URL")],
    ["NODE_ENV", process.env.NODE_ENV || "(unset)"]
  ];
  envRows.forEach(([k, v]) => console.log(`  ${k}: ${typeof v === "boolean" ? (v ? "yes" : "no") : v}`));

  const creds = smsService.resolveAtCredentials();
  console.log("\nAfrica's Talking:");
  console.log(`  username: ${creds.username || "(missing)"}`);
  console.log(`  api_key: ${maskKey("AT_API_KEY") !== "(not set)" ? maskKey("AT_API_KEY") : maskKey("AFRICASTALKING_API_KEY")}`);
  console.log(`  sender AT_SENDER_ID: ${creds.from || "(missing)"}`);
  console.log(`  sandbox: ${creds.isSandbox ? "YES" : "no"}`);

  const smsHealth = await smsService.getHealthStatus();
  console.log(`  startup_initialized: ${smsHealth.initialized ? "YES" : "NO"}`);
  if (smsHealth.startup_errors?.length) {
    console.log(`  startup_errors: ${smsHealth.startup_errors.join(" | ")}`);
  }

  const emailHealth = getEmailMessagingHealth();

  console.log("\nSMS channel:");
  console.log(JSON.stringify(
    {
      ready: smsHealth.ready,
      provider: smsHealth.provider,
      queue_backend: smsHealth.queue_backend,
      warnings: smsHealth.warnings || []
    },
    null,
    2
  ));

  console.log("\nEmail channel:");
  console.log(JSON.stringify(
    {
      ready: emailChannelReady(),
      smtp_configured: emailHealth.smtp_configured,
      sendgrid_configured: emailHealth.sendgrid_configured,
      preference: emailHealth.email_provider_preference,
      from: emailHealth.email_from_address
    },
    null,
    2
  ));

  const issues = [];
  if (!smsChannelReady()) {
    issues.push("SMS not ready — set AT_API_KEY + AT_USERNAME (or AFRICASTALKING_*).");
  } else if (creds.isSandbox) {
    issues.push("SMS sandbox: only phone numbers registered in Africa's Talking sandbox dashboard will receive SMS.");
  } else if (!creds.from) {
    issues.push("SMS live mode: set AT_FROM to your approved Africa's Talking Sender ID.");
  }
  if (!emailChannelReady()) {
    issues.push("Email not ready — set SMTP_HOST/USER/PASS or SENDGRID_API_KEY.");
  }
  if (String(process.env.NODE_ENV || "") !== "production") {
    issues.push("NODE_ENV is not production (OK for local UAT; set production on VPS).");
  }
  if (!keySet("REDIS_URL")) {
    issues.push("REDIS_URL unset — app uses in-memory fallback (OK locally; set redis:// on VPS).");
  }

  if (issues.length) {
    console.log("\nRecommendations:");
    issues.forEach((line) => console.log(`  - ${line}`));
  } else {
    console.log("\n[ok] SMS and email channels appear configured.");
  }

  if (doSend) {
    const phone = String(process.env.IMIS_TEST_SMS_PHONE || "").trim();
    const email = String(process.env.IMIS_TEST_EMAIL || "").trim();
    console.log("\nLive send tests:");
    if (phone && smsChannelReady()) {
      try {
        const r = await sendTransactionalSms({
          to: phone,
          text: `IMIS preflight SMS ${new Date().toISOString()}`
        });
        console.log(`  SMS → ${phone}: ok (${r?.provider || "sent"})`);
      } catch (err) {
        console.log(`  SMS → ${phone}: FAIL — ${err.message}`);
      }
    } else if (phone) {
      console.log("  SMS: skipped (channel not ready)");
    } else {
      console.log("  SMS: set IMIS_TEST_SMS_PHONE=+2547… and re-run with --send");
    }
    if (email && emailChannelReady()) {
      try {
        await sendTransactionalEmail({
          to: email,
          subject: "IMIS email preflight test",
          text: `Test message at ${new Date().toISOString()}`
        });
        console.log(`  Email → ${email}: ok`);
      } catch (err) {
        console.log(`  Email → ${email}: FAIL — ${err.message}`);
      }
    } else if (email) {
      console.log("  Email: skipped (channel not ready)");
    } else {
      console.log("  Email: set IMIS_TEST_EMAIL=you@domain.com and re-run with --send");
    }
  } else {
    console.log("\nOptional live test:");
    console.log("  IMIS_TEST_SMS_PHONE=+2547XXXXXXXX IMIS_TEST_EMAIL=you@mail.com npm run messaging:preflight -- --send");
  }

  const exitCode = smsChannelReady() || emailChannelReady() ? 0 : 1;
  process.exit(exitCode);
}

main().catch((err) => {
  console.error("[messaging-preflight]", err.message);
  process.exit(1);
});
