#!/usr/bin/env node
"use strict";
/**
 * Browser E2E: API login → dashboard → click Assessment & Academic → verify workspace stays open.
 * Run: node scripts/aa-nav-browser-test.js
 */
const BASE = process.env.IMIS_BASE_URL || "http://localhost:5080";
const USER = process.env.IMIS_SSD_USER || "952252";
const PASS = process.env.IMIS_SSD_PASS || "Sheeza@2015";

function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForServer(maxMs = 120000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try {
      const info = await fetch(`${BASE}/api/build-info`).then((r) => r.json());
      if (info?.public_dashboard?.dash_bundle_id === "rev576-v1") return info;
      console.log("Waiting for rev576-v1 server, got:", info?.public_dashboard?.dash_bundle_id);
    } catch (_) {
      console.log("Waiting for server at", BASE);
    }
    await wait(2000);
  }
  throw new Error(`Server not ready with rev576-v1 at ${BASE}`);
}

async function apiLogin() {
  const csrfRes = await fetch(`${BASE}/api/csrf-token`);
  const csrfData = await csrfRes.json().catch(() => ({}));
  const csrfToken = csrfData.csrfToken || csrfData.token || "";
  const loginRes = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {})
    },
    body: JSON.stringify({
      username: USER,
      password: PASS,
      portal_tab: "developer",
      portal_role: "SUPER_SYSTEM_DEVELOPER",
      otpChannel: "none",
      institution_code: ""
    })
  });
  const loginData = await loginRes.json().catch(() => ({}));
  if (!loginRes.ok || !loginData.token) {
    throw new Error(`Login failed (${loginRes.status}): ${loginData.error || loginData.message || "no token"}`);
  }
  return loginData.token;
}

async function main() {
  let puppeteer;
  try {
    puppeteer = require("puppeteer");
  } catch (_) {
    console.error("Install puppeteer: npm install puppeteer --no-save");
    process.exit(2);
  }

  const buildInfo = await waitForServer();
  console.log("Server OK:", buildInfo.public_dashboard.dash_bundle_id);

  const token = await apiLogin();
  console.log("API login OK");

  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage();
  page.setDefaultTimeout(120000);

  const logs = [];
  page.on("console", (msg) => logs.push(`[${msg.type()}] ${msg.text()}`));

  try {
    await page.evaluateOnNewDocument((t) => {
      localStorage.setItem("token", t);
      sessionStorage.setItem("imis_role", "SUPER_SYSTEM_DEVELOPER");
    }, token);

    await page.goto(`${BASE}/dashboard.html`, { waitUntil: "networkidle2" });
    await wait(15000);

    await page.waitForFunction(
      () =>
        typeof window.openModule === "function" &&
        document.querySelector('#enterpriseSidebarNav button[data-module="assessment-academic"]'),
      { timeout: 120000 }
    );

    const bundle = await page.evaluate(() => window.CLIENT_UI_BUNDLE_ID || "");
    console.log("Loaded dashboard bundle:", bundle);
    if (bundle !== "rev576-v1") {
      throw new Error(`Wrong bundle loaded: ${bundle} (expected rev576-v1). Restart Node server.`);
    }

    await page.click('#enterpriseSidebarNav button[data-module="assessment-academic"]');
    await wait(2500);

    const state = await page.evaluate(() => ({
      currentModule: window.currentModule,
      stored: sessionStorage.getItem("imis_dashboard_module"),
      workspaceActive: document.body.classList.contains("imis-workspace-module-active"),
      hasAaTabs: Boolean(document.querySelector(".aa-tab-bar")),
      hasAaRoot: Boolean(document.querySelector(".aa-module-root, [data-aa-shell-host]")),
      entPanelDisplay: document.getElementById("panel-enterprise")?.style.display || "",
      topAreaVisible: (() => {
        const el = document.getElementById("dashboardTopArea");
        return el && !el.hidden && el.style.display !== "none";
      })(),
      moduleTitle: document.getElementById("moduleTitle")?.textContent || "",
      formSnippet: (document.getElementById("formArea")?.innerHTML || "").slice(0, 200)
    }));

    console.log("After AA click:", JSON.stringify(state, null, 2));

    const ok =
      state.currentModule === "assessment-academic" &&
      state.stored === "assessment-academic" &&
      state.workspaceActive &&
      (state.hasAaTabs || state.hasAaRoot) &&
      state.entPanelDisplay !== "block" &&
      !state.topAreaVisible;

    if (!ok) {
      console.error("FAIL: Assessment & Academic did not stay open.");
      console.error("Recent console:", logs.slice(-20).join("\n"));
      process.exit(1);
    }

    console.log("PASS: Assessment & Academic stayed open with workspace locked.");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
