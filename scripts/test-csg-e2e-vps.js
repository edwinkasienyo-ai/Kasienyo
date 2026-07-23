#!/usr/bin/env node
"use strict";

/**
 * CSG end-to-end checks on VPS (health, sync, dashboard, optional live test send).
 * Live send: CSG_E2E_PHONE=+254... node scripts/test-csg-e2e-vps.js
 */
const http = require("http");
const https = require("https");

const BASE = String(process.env.CSG_E2E_BASE || "http://127.0.0.1:5002").replace(/\/+$/, "");
const E2E_PHONE = String(process.env.CSG_E2E_PHONE || "").trim();

function fetchJson(path, options = {}) {
  const url = new URL(path.startsWith("http") ? path : `${BASE}${path}`);
  const lib = url.protocol === "https:" ? https : http;
  const opts = {
    hostname: url.hostname,
    port: url.port || (url.protocol === "https:" ? 443 : 80),
    path: url.pathname + url.search,
    method: options.method || "GET",
    headers: { Accept: "application/json", ...(options.headers || {}) },
    rejectUnauthorized: false
  };
  if (options.body) {
    opts.headers["Content-Type"] = "application/json";
  }
  return new Promise((resolve, reject) => {
    const req = lib.request(opts, (res) => {
      let data = "";
      res.on("data", (c) => { data += c; });
      res.on("end", () => {
        let json = null;
        try { json = data ? JSON.parse(data) : null; } catch (_) { json = { raw: data }; }
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return fetchJson(res.headers.location, options).then(resolve).catch(reject);
        }
        resolve({ status: res.statusCode, json });
      });
    });
    req.on("error", reject);
    if (options.body) req.write(JSON.stringify(options.body));
    req.end();
  });
}

async function run(name, fn) {
  try {
    await fn();
    console.log(`  PASS ${name}`);
    return true;
  } catch (err) {
    console.error(`  FAIL ${name}:`, err.message);
    return false;
  }
}

async function main() {
  let passed = 0;
  let failed = 0;
  async function check(name, fn) {
    if (await run(name, fn)) passed += 1;
    else failed += 1;
  }

  await check("health endpoint", async () => {
    const res = await fetchJson("/api/central-sms-gateway/health");
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    if (!res.json?.ok) throw new Error("ok !== true");
    if (!Array.isArray(res.json.providers)) throw new Error("missing providers");
  });

  await check("device sync module loads", async () => {
    const { syncDevicesFromRelay } = require("../src/services/csg/csgDeviceSyncService");
    const { query } = require("../src/config/db");
    const sync = await syncDevicesFromRelay(query);
    if (typeof sync.relay_online !== "boolean") throw new Error("bad sync result");
    console.log(`       relay_online=${sync.relay_online} devices_synced=${sync.devices_synced}`);
  });

  await check("full dashboard service", async () => {
    const csg = require("../src/services/csg/csgService");
    const { query } = require("../src/config/db");
    const dash = await csg.getFullDashboard(query, 3);
    if (!dash.health) throw new Error("missing health");
    if (!dash.how_it_works) throw new Error("missing how_it_works");
    console.log(`       gateway_online=${dash.health.gateway_online} templates=${(dash.templates || []).length}`);
  });

  if (E2E_PHONE) {
    await check(`live relay send to ${E2E_PHONE.slice(0, 6)}***`, async () => {
      const { buildRelayAdapter } = require("../src/services/csg/csgDeviceSyncService");
      const adapter = buildRelayAdapter();
      const result = await adapter.send({
        recipient_phone: E2E_PHONE,
        rendered_body: "IMIS SYSTEM:\nCSG E2E test — if you received this, your gateway line is working."
      });
      if (!result.success) throw new Error(result.error || "send failed");
    });
  } else {
    console.log("  SKIP live SMS (set CSG_E2E_PHONE=+254... to test real delivery)");
  }

  console.log(`\nCSG E2E: ${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
