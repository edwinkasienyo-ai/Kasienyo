#!/usr/bin/env node
"use strict";
/** Timed merit/moderation with in-page timeout so we never hang indefinitely. */
require("dotenv").config();
const jwt = require("jsonwebtoken");
const { chromium } = require("playwright");
const { query } = require("../src/config/db");

const BASE = (process.argv[2] || "http://127.0.0.1:5080").replace(/\/$/, "");
const TAB_TIMEOUT_MS = 90000;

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
  const u = rows[0];
  return jwt.sign(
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
  );
}

async function routeTab(page, tab, pauseMs) {
  const wall0 = Date.now();
  const result = await page.evaluate(
    async ({ tab, pauseMs, tabTimeoutMs }) => {
      const withTimeout = (promise, ms, label) =>
        Promise.race([
          promise,
          new Promise((_, reject) => setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms))
        ]);

      const t0 = performance.now();
      try {
        await withTimeout(
          (async () => {
            if (window.IMIS_EXAM_ENGINE?.routeSubmodule) {
              await window.IMIS_EXAM_ENGINE.routeSubmodule(tab);
            } else {
              await openModule("system-cbc-editor", { examTab: tab });
            }
          })(),
          tabTimeoutMs,
          `routeSubmodule(${tab})`
        );
        await new Promise((r) => setTimeout(r, pauseMs));
        return {
          ok: true,
          tab,
          phaseLen: document.querySelector(".imis-exam-phase-module")?.innerHTML?.length || 0,
          formLen: document.getElementById("formArea")?.innerHTML?.length || 0,
          title: document.getElementById("moduleTitle")?.textContent || "",
          clientMs: Math.round(performance.now() - t0)
        };
      } catch (err) {
        return {
          ok: false,
          tab,
          error: String(err.message || err),
          phaseLen: document.querySelector(".imis-exam-phase-module")?.innerHTML?.length || 0,
          formLen: document.getElementById("formArea")?.innerHTML?.length || 0,
          clientMs: Math.round(performance.now() - t0)
        };
      }
    },
    { tab, pauseMs, tabTimeoutMs: TAB_TIMEOUT_MS }
  );
  return { wallMs: Date.now() - wall0, ...result };
}

async function main() {
  const token = await mintToken();
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage();
  await page.addInitScript((t) => localStorage.setItem("token", t), token);

  console.log("Step 1: dashboard load...");
  const t1 = Date.now();
  await page.goto(`${BASE}/dashboard.html`, { waitUntil: "commit", timeout: 180000 });
  await page.waitForFunction(() => typeof window.openModule === "function", null, { timeout: 60000 });
  console.log(`  done in ${Date.now() - t1}ms`);

  console.log("Step 2: exam scripts (lazy load)...");
  const t2 = Date.now();
  await page.evaluate(async () => {
    if (window.IMIS_MODULE_LOADER?.ensureExamScriptsLoaded) {
      await window.IMIS_MODULE_LOADER.ensureExamScriptsLoaded();
    }
  });
  console.log(`  done in ${Date.now() - t2}ms`);

  await page.waitForTimeout(3000);

  console.log("Step 3: open exam module...");
  const t3 = Date.now();
  await page.evaluate(async () => { await openModule("system-cbc-editor"); });
  console.log(`  done in ${Date.now() - t3}ms`);

  await page.waitForTimeout(3000);

  console.log("Step 4: Merit List tab (90s in-page timeout)...");
  const merit = await routeTab(page, "merit-list", 3000);
  console.log(JSON.stringify(merit, null, 2));

  await page.waitForTimeout(3000);

  console.log("Step 5: Moderation tab (90s in-page timeout)...");
  const mod = await routeTab(page, "moderation", 3000);
  console.log(JSON.stringify(mod, null, 2));

  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
