#!/usr/bin/env node
"use strict";
const base = process.argv[2] || "http://127.0.0.1:5080";
const password = process.env.IMIS_TEST_PASSWORD || "Sheeza@2015";
const SSD_CODE = "254/SSD/001";
const SCHOOL_CODE = "042/KC/CS/001";

async function tryLogin(label, body) {
  const res = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  console.log(
    `${label}: HTTP ${res.status} field=${data.field || "-"} error=${data.error || "-"} role=${data.role || "-"} token=${data.token ? "yes" : "no"} otp=${data.otp_sent ? "yes" : "no"}`
  );
  return { ok: res.ok, data };
}

async function main() {
  const badInst = await tryLogin("Bad institution", {
    institution_code: "999/XX/CS/001",
    username: "952252",
    password
  });
  const badUser = await tryLogin("Bad username", {
    institution_code: SSD_CODE,
    username: "NO_SUCH_USER",
    password
  });
  const badPass = await tryLogin("Bad password", {
    institution_code: SSD_CODE,
    username: "952252",
    password: "wrong-password-xyz"
  });
  const wrongSchool = await tryLogin("952252 on school code (blocked)", {
    institution_code: SCHOOL_CODE,
    username: "952252",
    password
  });
  const good = await tryLogin("Valid SSD login", {
    institution_code: SSD_CODE,
    username: "952252",
    password
  });
  const pass =
    !badInst.ok &&
    badInst.data.field === "institution_code" &&
    !badUser.ok &&
    badUser.data.field === "username" &&
    !badPass.ok &&
    badPass.data.field === "password" &&
    !wrongSchool.ok &&
    good.ok &&
    good.data.role === "SUPER_SYSTEM_DEVELOPER" &&
    (good.data.token || good.data.credentials_verified || good.data.otp_sent);
  process.exit(pass ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
