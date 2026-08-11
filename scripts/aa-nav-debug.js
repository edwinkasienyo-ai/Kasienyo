#!/usr/bin/env node
"use strict";
const puppeteer = require("puppeteer");
const BASE = "http://localhost:5080";

(async () => {
  const csrf = await fetch(`${BASE}/api/csrf-token`).then((r) => r.json());
  const login = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf.csrfToken || "" },
    body: JSON.stringify({
      username: "952252",
      password: "Sheeza@2015",
      portal_tab: "developer",
      portal_role: "SUPER_SYSTEM_DEVELOPER",
      otpChannel: "none"
    })
  }).then((r) => r.json());

  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage();
  page.setDefaultTimeout(180000);
  await page.evaluateOnNewDocument((t) => {
    localStorage.setItem("token", t);
    sessionStorage.setItem("imis_role", "SUPER_SYSTEM_DEVELOPER");
  }, login.token);
  await page.goto(`${BASE}/dashboard.html`, { waitUntil: "networkidle2" });
  await new Promise((r) => setTimeout(r, 20000));

  const info = await page.evaluate(() => ({
    url: location.href,
    bundle: window.CLIENT_UI_BUNDLE_ID,
    sidebar: Boolean(document.getElementById("enterpriseSidebarNav")),
    aaBtn: Boolean(document.querySelector('#enterpriseSidebarNav button[data-module="assessment-academic"]')),
    navButtons: [...document.querySelectorAll("#enterpriseSidebarNav button[data-module]")].map((b) => b.dataset.module),
    initErr: document.querySelector(".init-error-banner, .form-notice.error")?.textContent?.trim() || "",
    moduleTitle: document.getElementById("moduleTitle")?.textContent || ""
  }));
  console.log(JSON.stringify(info, null, 2));
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
