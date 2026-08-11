"use strict";

const { claimPendingMessages, updateMessageStatus } = require("./csgRepository");
const { processMessageRow } = require("./csgService");

let workerTimer = null;
let workerRunning = false;
let workerDisabled = false;
let workerDisableLogged = false;

function backoffMs(attempt) {
  return Math.min(60000, 1500 * Math.pow(2, Math.max(0, attempt - 1)));
}

async function csgTablesAvailable(query) {
  const rows = await query(
    "SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'csg_messages' LIMIT 1"
  ).catch(() => []);
  return rows.length > 0;
}

async function runCsgWorkerTick(query) {
  if (workerDisabled || workerRunning) return;
  workerRunning = true;
  try {
    if (!(await csgTablesAvailable(query))) {
      workerDisabled = true;
      stopCsgWorker();
      if (!workerDisableLogged) {
        workerDisableLogged = true;
        console.warn("[csg_worker] disabled — csg_messages table missing (run CSG migration when ready)");
      }
      return;
    }
    const critical = await claimPendingMessages(query, 5, true);
    for (const row of critical) {
      try {
        // eslint-disable-next-line no-await-in-loop
        await processMessageRow(query, row);
      } catch (err) {
        console.warn("[csg_worker] critical", row.id, err.message);
      }
    }
    const bulk = await claimPendingMessages(query, 8, false);
    for (const row of bulk) {
      if (row.status === "retrying") {
        const wait = backoffMs(Number(row.attempt_count || 0));
        const updatedAt = new Date(row.updated_at || row.created_at).getTime();
        if (Date.now() - updatedAt < wait) {
          // eslint-disable-next-line no-await-in-loop
          await updateMessageStatus(query, row.id, { status: "pending" });
          continue;
        }
      }
      try {
        // eslint-disable-next-line no-await-in-loop
        await processMessageRow(query, row);
      } catch (err) {
        console.warn("[csg_worker] bulk", row.id, err.message);
      }
    }
  } catch (err) {
    console.warn("[csg_worker]", err.message || err);
  } finally {
    workerRunning = false;
  }
}

function startCsgWorker(query, intervalMs = 2500) {
  if (workerTimer || workerDisabled) return;
  if (String(process.env.IIMS_DISABLE_CSG_WORKER || "").trim() === "1") {
    console.log("[csg_worker] disabled via IIMS_DISABLE_CSG_WORKER=1");
    workerDisabled = true;
    return;
  }
  const ms = Math.max(1000, Number(process.env.CSG_WORKER_INTERVAL_MS || intervalMs || 2500));
  workerTimer = setInterval(() => {
    void runCsgWorkerTick(query);
  }, ms);
  void runCsgWorkerTick(query);
  console.log(`[csg_worker] started (interval ${ms}ms)`);
}

function stopCsgWorker() {
  if (workerTimer) clearInterval(workerTimer);
  workerTimer = null;
}

module.exports = {
  startCsgWorker,
  stopCsgWorker,
  runCsgWorkerTick
};
