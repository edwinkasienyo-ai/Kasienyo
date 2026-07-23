"use strict";

const JOEL_OMINO_CODE = "042/CS/001";

const ALERT_COOLDOWN_MS = Number(process.env.IMIS_OPS_ALERT_COOLDOWN_MS || 120000);
const recentAlerts = new Map();

function cleanText(value, max = 1200) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function alertKey(category, institutionId, detail) {
  return `${category}::${institutionId || 0}::${cleanText(detail, 120)}`;
}

function shouldThrottle(key) {
  const now = Date.now();
  const last = recentAlerts.get(key) || 0;
  if (now - last < ALERT_COOLDOWN_MS) return true;
  recentAlerts.set(key, now);
  if (recentAlerts.size > 500) {
    const cutoff = now - ALERT_COOLDOWN_MS * 2;
    for (const [k, ts] of recentAlerts.entries()) {
      if (ts < cutoff) recentAlerts.delete(k);
    }
  }
  return false;
}

async function sendTelegramMessage(text) {
  const token = String(process.env.TELEGRAM_BOT_TOKEN || "").trim();
  const chatId = String(process.env.TELEGRAM_CHAT_ID || "").trim();
  if (!token || !chatId) return false;
  const body = cleanText(text, 3500);
  if (!body) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: body, disable_web_page_preview: true })
    });
    return res.ok;
  } catch (err) {
    console.error("[opsAlert] telegram send failed:", err?.message || err);
    return false;
  }
}

async function sendOpsAlert(category, message, context = {}) {
  const institutionId = Number(context.institutionId || context.institution_id || 0) || null;
  const batchId = context.batchId || context.batch_id || null;
  const detail = cleanText(context.detail || message, 200);
  const key = alertKey(category, institutionId, detail);
  if (shouldThrottle(key)) return false;

  const lines = [
    `IMIS OPS ALERT — ${cleanText(category, 80)}`,
    cleanText(message, 900)
  ];
  if (institutionId) lines.push(`Institution: ${institutionId}`);
  if (batchId) lines.push(`Batch: ${batchId}`);
  if (context.userId) lines.push(`User: ${context.userId}`);
  if (context.error) lines.push(`Error: ${cleanText(context.error, 300)}`);

  const sent = await sendTelegramMessage(lines.join("\n"));
  if (!sent) {
    console.error("[opsAlert]", category, message, context);
  }
  return sent;
}

module.exports = {
  sendOpsAlert,
  sendTelegramMessage
};
