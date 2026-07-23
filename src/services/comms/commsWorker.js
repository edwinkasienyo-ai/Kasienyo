"use strict";

const {
  ensureCommsTables,
  claimPendingMessages,
  updateMessageStatus,
  insertDeliveryLog,
  countSentToday,
  parseConfig,
  getProviderById
} = require("./commsRepository");
const { buildAdapter } = require("./commsService");

const PRIORITY_WEIGHT = { emergency: 0, high: 1, medium: 2, low: 3 };
const rateBuckets = new Map();

let workerTimer = null;
let workerRunning = false;

function backoffMs(attempt) {
  return Math.min(60000, 2000 * Math.pow(2, Math.max(0, attempt - 1)));
}

function canSendForProvider(providerId, ratePerMinute) {
  const key = String(providerId);
  const now = Date.now();
  const windowMs = 60000;
  const bucket = rateBuckets.get(key) || [];
  const fresh = bucket.filter((ts) => now - ts < windowMs);
  if (fresh.length >= ratePerMinute) {
    rateBuckets.set(key, fresh);
    return false;
  }
  fresh.push(now);
  rateBuckets.set(key, fresh);
  return true;
}

async function processOneMessage(query, row) {
  if (!row?.provider_id || !row.provider_enabled) {
    await updateMessageStatus(query, row.id, {
      status: "failed",
      last_error: "SMS provider disabled or missing."
    });
    await insertDeliveryLog(query, row.id, "failed", "provider disabled");
    return;
  }

  const cfg = parseConfig({ config_json: row.provider_config });
  const dailyLimit = Number(cfg.daily_limit || 0);
  if (dailyLimit > 0) {
    const sentToday = await countSentToday(query, row.institution_id, row.provider_id);
    if (sentToday >= dailyLimit) {
      return;
    }
  }

  const ratePerMinute = Math.max(1, Number(cfg.rate_per_minute || 6));
  if (!canSendForProvider(row.provider_id, ratePerMinute)) {
    return;
  }

  const attempt = Number(row.attempt_count || 0) + 1;
  await updateMessageStatus(query, row.id, {
    status: "processing",
    attempt_count: attempt
  });
  await insertDeliveryLog(query, row.id, "retrying", null);

  const provider = await getProviderById(query, row.institution_id, row.provider_id);
  let adapter;
  try {
    adapter = buildAdapter(provider);
  } catch (err) {
    await updateMessageStatus(query, row.id, {
      status: "failed",
      last_error: err.message || "Adapter error"
    });
    await insertDeliveryLog(query, row.id, "failed", err.message);
    return;
  }

  try {
    const result = await adapter.send(row);
    if (result.success) {
      const now = new Date();
      await updateMessageStatus(query, row.id, {
        status: result.event === "delivered" ? "delivered" : "sent",
        sent_at: now,
        delivered_at: result.event === "delivered" ? now : null,
        last_error: null
      });
      await insertDeliveryLog(query, row.id, result.event || "sent", result.raw || null);
      return;
    }
    const maxAttempts = Number(row.max_attempts || cfg.max_retries || 3);
    if (attempt >= maxAttempts) {
      await updateMessageStatus(query, row.id, {
        status: "failed",
        last_error: result.error || "Send failed"
      });
      await insertDeliveryLog(query, row.id, "failed", result.raw || result.error);
    } else {
      await updateMessageStatus(query, row.id, {
        status: "retry",
        last_error: result.error || "Send failed"
      });
      await insertDeliveryLog(query, row.id, "failed", result.raw || result.error);
    }
  } catch (err) {
    const maxAttempts = Number(row.max_attempts || cfg.max_retries || 3);
    const msg = err.name === "AbortError" ? "Relay timeout" : (err.message || "Send error");
    if (attempt >= maxAttempts) {
      await updateMessageStatus(query, row.id, { status: "failed", last_error: msg });
    } else {
      await updateMessageStatus(query, row.id, { status: "retry", last_error: msg });
    }
    await insertDeliveryLog(query, row.id, "failed", msg);
  }
}

async function runCommsWorkerTick(query) {
  if (workerRunning) return;
  workerRunning = true;
  try {
    await ensureCommsTables(query);
    const rows = await claimPendingMessages(query, 8);
    for (const row of rows) {
      if (row.status === "retry") {
        const wait = backoffMs(Number(row.attempt_count || 0));
        const updatedAt = new Date(row.updated_at || row.created_at).getTime();
        if (Date.now() - updatedAt < wait) continue;
      }
      await processOneMessage(query, row);
    }
  } catch (err) {
    console.warn("[comms_worker]", err.message || err);
  } finally {
    workerRunning = false;
  }
}

function startCommsWorker(query, intervalMs = 3000) {
  if (workerTimer) return;
  const ms = Math.max(1000, Number(intervalMs || 3000));
  workerTimer = setInterval(() => {
    void runCommsWorkerTick(query);
  }, ms);
  void runCommsWorkerTick(query);
  console.log(`[comms_worker] started (interval ${ms}ms)`);
}

function stopCommsWorker() {
  if (workerTimer) clearInterval(workerTimer);
  workerTimer = null;
}

module.exports = {
  startCommsWorker,
  stopCommsWorker,
  runCommsWorkerTick,
  PRIORITY_WEIGHT
};
