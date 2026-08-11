#!/usr/bin/env node
"use strict";
/**
 * Phase 1 manual verification harness (4a–4g) — headless Chromium + dev JWT.
 */
const fs = require("fs");
const path = require("path");
require("dotenv").config();
const jwt = require("jsonwebtoken");
const { chromium } = require("playwright");
const { query } = require("../src/config/db");

const ROOT = path.join(__dirname, "..");
const BASE = (process.argv[2] || "http://127.0.0.1:5080").replace(/\/$/, "");
const STEP_TIMEOUT_MS = Number(process.env.IMIS_VERIFY_STEP_MS || 60000);

function withStepTimeout(promise, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`Step timed out after ${STEP_TIMEOUT_MS}ms: ${label}`)), STEP_TIMEOUT_MS)
    )
  ]);
}

function resolveJwtSecret() {
  const explicit = String(process.env.JWT_SECRET || "").trim();
  if (explicit) return explicit;
  if (process.env.NODE_ENV !== "production") return "iims-dev-insecure-secret-change-in-production";
  return "";
}

async function mintToken() {
  const institutionId = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
  const rows = await query(
    `SELECT id, username, role, institution_id, full_name FROM users
     WHERE institution_id=? AND is_active=1 AND is_suspended=0 AND must_change_password=0
     ORDER BY CASE WHEN role IN ('HEAD_OF_INSTITUTION','SUPER_SYSTEM_DEVELOPER') THEN 0 ELSE 1 END LIMIT 1`,
    [institutionId]
  );
  if (!rows.length) throw new Error("No test user");
  const u = rows[0];
  return {
    token: jwt.sign(
      {
        id: u.id,
        username: u.username,
        role: u.role,
        institution_id: u.institution_id,
        full_name: u.full_name || u.username,
        login_session_started_at: new Date().toISOString().slice(0, 19).replace("T", " ")
      },
      resolveJwtSecret(),
      { expiresIn: "4h" }
    ),
    user: u
  };
}

function isExamJs(url) {
  return /imis-exam|exam-v2|html2pdf|imis-merit-list|imis-marks-entry-wizard|imis-marks-entry-window|chart\.umd/i.test(url);
}

function measureStaticEagerKb() {
  const html = fs.readFileSync(path.join(ROOT, "public/dashboard.html"), "utf8");
  const stripped = html.replace(/<!--[\s\S]*?-->/g, "");
  const re = /script src="([^"]+)"/g;
  let m;
  let total = 0;
  while ((m = re.exec(stripped))) {
    const src = m[1].split("?")[0];
    const hit = path.join(ROOT, "public", src.replace(/^\//, ""));
    if (fs.existsSync(hit)) total += fs.statSync(hit).size;
  }
  return Math.round(total / 1024);
}

async function examPanelReady(page) {
  return page.evaluate(() => {
    const chunks = [
      document.getElementById("examMgmtSubmodulePanel")?.innerHTML,
      document.querySelector(".imis-exam-phase-module")?.innerHTML,
      document.getElementById("formArea")?.innerHTML
    ].filter(Boolean);
    const text = chunks.join(" ").trim();
    return { ready: text.length > 500, len: text.length };
  });
}

async function openExamTab(page, examTab) {
  await withStepTimeout(
    page.evaluate(async (tab) => {
      if (tab === "exam-entry") {
        await openModule("system-cbc-editor", { examTab: "exam-entry" });
        return;
      }
      await openModule("system-cbc-editor");
      if (window.IMIS_EXAM_ENGINE?.routeSubmodule) {
        await window.IMIS_EXAM_ENGINE.routeSubmodule(tab);
      }
    }, examTab),
    `openExamTab(${examTab})`
  );
  await page.waitForTimeout(Math.min(15000, STEP_TIMEOUT_MS));
  return examPanelReady(page);
}

async function waitForDashboardReady(page, timeoutMs = STEP_TIMEOUT_MS) {
  await page.waitForFunction(
    () => typeof window.openModule === "function" && document.getElementById("formArea"),
    null,
    { timeout: timeoutMs }
  );
}

async function collectJsTransfers(page) {
  return page.evaluate(() => {
    return performance.getEntriesByType("resource")
      .filter((e) => e.initiatorType === "script" || /\.js(\?|$)/.test(e.name))
      .map((e) => ({
        url: e.name,
        kb: Math.round((e.transferSize || e.encodedBodySize || 0) / 1024)
      }));
  });
}

async function main() {
  const { token, user } = await mintToken();
  console.log(`Testing as ${user.username} (${user.role}) inst=${user.institution_id}\n`);

  const browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"]
  });
  const context = await browser.newContext({ serviceWorkers: "block" });
  const page = await context.newPage();
  await page.addInitScript((t) => {
    localStorage.setItem("token", t);
  }, token);

  const consoleErrors = [];
  page.on("console", (msg) => { if (msg.type() === "error") consoleErrors.push(msg.text()); });
  page.on("pageerror", (err) => consoleErrors.push(String(err.message || err)));

  const results = {};

  // --- 4a fresh load (lazy on) — JWT only; never attempt MFA/OTP/biometric UI ---
  await withStepTimeout(
    page.goto(`${BASE}/dashboard.html`, { waitUntil: "commit", timeout: STEP_TIMEOUT_MS }),
    "4a page.goto dashboard.html"
  );
  await waitForDashboardReady(page, STEP_TIMEOUT_MS);
  await page.waitForFunction(
    () => typeof window.notify === "function" || typeof notify === "function",
    null,
    { timeout: STEP_TIMEOUT_MS }
  ).catch(() => {});

  const nav = await page.evaluate(() => {
    const n = performance.getEntriesByType("navigation")[0];
    return {
      domContentLoaded: n ? Math.round(n.domContentLoadedEventEnd) : null,
      loadEventEnd: n ? Math.round(n.loadEventEnd) : null,
      lcp: (() => {
        const l = performance.getEntriesByType("largest-contentful-paint");
        return l.length ? Math.round(l[l.length - 1].startTime) : null;
      })()
    };
  });
  const eagerJs = await collectJsTransfers(page);
  const staticEagerKb = measureStaticEagerKb();
  const eagerExam = eagerJs.filter((r) => isExamJs(r.url));
  const criticalErrors = consoleErrors.filter((e) => !/Content Security Policy|inline script/i.test(e));
  results["4a"] = {
    pass: staticEagerKb <= 3600 && staticEagerKb >= 3000 && eagerExam.length === 0,
    staticEagerKb,
    networkTransferKb: eagerJs.reduce((s, r) => s + r.kb, 0),
    eagerScriptCount: eagerJs.length,
    examScriptsOnEagerLoad: eagerExam.map((r) => r.url),
    timing: nav,
    consoleErrorCount: consoleErrors.length,
    criticalConsoleErrors: criticalErrors.slice(0, 3)
  };

  // --- 4b open exam module ---
  consoleErrors.length = 0;
  const beforeExam = await collectJsTransfers(page);
  await withStepTimeout(
    page.evaluate(async () => {
      if (window.IMIS_MODULE_LOADER?.ensureExamScriptsLoaded) {
        await window.IMIS_MODULE_LOADER.ensureExamScriptsLoaded();
      }
      await openModule("system-cbc-editor");
    }),
    "4b ensureExamScriptsLoaded + openModule"
  );
  await page.waitForTimeout(Math.min(15000, STEP_TIMEOUT_MS));
  const afterExam = await collectJsTransfers(page);
  const newExamScripts = afterExam.filter((a) => !beforeExam.some((b) => b.url === a.url) && isExamJs(a.url));
  const globals = await page.evaluate(() => ({
    IMIS_EXAM_WORKFLOW: !!window.IMIS_EXAM_WORKFLOW,
    IMIS_EXAM_ENGINE: !!window.IMIS_EXAM_ENGINE,
    IMIS_EXAM_ENGINE_REGISTRY: !!window.IMIS_EXAM_ENGINE_REGISTRY,
    loaderExamLoaded: window.IMIS_MODULE_LOADER?.EXAM_SCRIPTS?.length || 0
  }));
  const undefinedErr = consoleErrors.some((e) => /is not defined|ReferenceError/i.test(e));
  results["4b"] = {
    pass: globals.IMIS_EXAM_WORKFLOW && globals.IMIS_EXAM_ENGINE && !undefinedErr && newExamScripts.length >= 40,
    newExamScriptRequests: newExamScripts.length,
    globals,
    consoleErrors: consoleErrors.filter((e) => /is not defined|ReferenceError|Failed to load/i.test(e)).slice(0, 5)
  };

  // --- 4c exercise exam tabs (marks, merit, moderation) ---
  consoleErrors.length = 0;
  const tabResults = {};
  for (const [examTab, label] of [
    ["exam-entry", "marks-entry"],
    ["merit-list", "merit-list"],
    ["moderation", "moderation"]
  ]) {
    const panel = await openExamTab(page, examTab);
    const ui = await page.evaluate((tab) => ({
      hasEntryUi: !!document.getElementById("examV2EntryMethod"),
      phaseLen: document.querySelector(".imis-exam-phase-module")?.innerHTML?.length || 0,
      meritTable: !!document.querySelector("[data-merit-list], .imis-merit-list, .merit-list")
    }), examTab);
    const marksInput = await page.$("input[type='number'], input[data-mark], .marks-entry-input input");
    let markOp = null;
    if (examTab === "exam-entry" && marksInput) {
      await marksInput.fill("12");
      markOp = { filled: true };
    }
    const pass =
      examTab === "exam-entry"
        ? ui.hasEntryUi || panel.len > 500
        : panel.len > 500 || ui.phaseLen > 500;
    tabResults[label] = { pass, panelLen: panel.len, markOperation: markOp, ui };
  }
  results["4c"] = {
    pass: Object.values(tabResults).every((t) => t.pass),
    tabs: tabResults,
    consoleErrors: consoleErrors.filter((e) => /is not defined|ReferenceError|Failed to load/i.test(e)).slice(0, 5)
  };

  // --- 4d charts on dashboard ---
  consoleErrors.length = 0;
  await page.evaluate(async () => { await openModule("dashboard"); });
  await page.waitForTimeout(8000);
  const chartState = await page.evaluate(() => ({
    chartDefined: typeof Chart !== "undefined",
    chartScripts: [...document.querySelectorAll("script[src]")].filter((s) => /chart\.umd/i.test(s.src)).length,
    canvasCount: document.querySelectorAll("canvas").length
  }));
  results["4d"] = {
    pass: chartState.chartDefined && chartState.chartScripts >= 1,
    ...chartState,
    consoleErrors: consoleErrors.slice(0, 3)
  };

  // --- 4e non-exam module (finance) — no new exam/chart loads ---
  const snapBefore = new Set((await collectJsTransfers(page)).map((r) => r.url));
  consoleErrors.length = 0;
  await page.evaluate(async () => {
    await openModule("learner-attendance-management");
  });
  await page.waitForTimeout(5000);
  const snapAfter = await collectJsTransfers(page);
  const leaked = snapAfter.filter((r) => !snapBefore.has(r.url) && isExamJs(r.url));
  results["4e"] = {
    pass: leaked.length === 0,
    newExamOrChartRequests: leaked.map((r) => r.url)
  };

  // --- 4f re-open exam 3x — no duplicate network fetches ---
  const fetchCounts = new Map();
  const track = (req) => {
    if (req.resourceType() !== "script") return;
    const u = req.url();
    if (!isExamJs(u)) return;
    fetchCounts.set(u, (fetchCounts.get(u) || 0) + 1);
  };
  page.on("request", track);
  for (let i = 0; i < 3; i++) {
    await page.evaluate(async () => {
      await openModule("learner-attendance-management");
      await openModule("system-cbc-editor");
    });
    await page.waitForTimeout(4000);
  }
  page.off("request", track);
  const refetched = [...fetchCounts.entries()].filter(([, c]) => c > 1);
  results["4f"] = {
    pass: refetched.length === 0,
    duplicateFetches: refetched.slice(0, 5)
  };

  // --- 4g rollback ?lazy=0 ---
  await context.close();
  const ctx2 = await browser.newContext({ serviceWorkers: "block" });
  const page2 = await ctx2.newPage();
  await page2.addInitScript((t) => {
    localStorage.setItem("token", t);
  }, token);
  await withStepTimeout(
    page2.goto(`${BASE}/dashboard.html?lazy=0`, { waitUntil: "domcontentloaded", timeout: STEP_TIMEOUT_MS }),
    "4g page.goto dashboard?lazy=0"
  );
  await waitForDashboardReady(page2, STEP_TIMEOUT_MS);
  const rollbackJs = await collectJsTransfers(page2);
  const rollbackExam = rollbackJs.filter((r) => isExamJs(r.url));
  results["4g"] = {
    pass: rollbackExam.length >= 40,
    eagerExamScriptCount: rollbackExam.length,
    lazyFlagOff: await page2.evaluate(() => window.IMIS_MODULE_LOADER?.lazyLoadingEnabled?.() === false)
  };

  await browser.close();

  console.log(JSON.stringify(results, null, 2));
  const allPass = Object.entries(results).every(([, v]) => v.pass);
  console.log("\nOverall:", allPass ? "PASS" : "FAIL");
  process.exit(allPass ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
