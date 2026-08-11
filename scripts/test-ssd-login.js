#!/usr/bin/env node
"use strict";
const base = process.argv[2] || "http://127.0.0.1:5080";
const password = process.env.IMIS_TEST_PASSWORD || "Sheeza@2015";

async function tryLogin(label, body) {
  const res = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  const ok = res.ok && Boolean(data.token);
  console.log(`${label}: HTTP ${res.status} token=${ok ? "yes" : "no"} role=${data.role || "-"} error=${data.error || "-"}`);
  return ok;
}

async function main() {
  const ssdOk = await tryLogin("SSD portal", {
    username: "952252",
    password,
    portal_role: "SUPER_SYSTEM_DEVELOPER",
    portal_tab: "developer",
    institution_code: "",
    otpChannel: "none"
  });
  const sdBlocked = await tryLogin("SD portal (should fail)", {
    username: "952252",
    password,
    portal_role: "SYSTEM_DEVELOPER",
    portal_tab: "system-developer",
    institution_code: "",
    otpChannel: "none"
  });
  process.exit(ssdOk && !sdBlocked ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
