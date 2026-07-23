#!/usr/bin/env node
"use strict";
/**
 * Pull institution data from production (www.theimis.com server) into local MySQL.
 *
 * Usage:
 *   node scripts/sync-institution-from-production.js --code=043/CS/001
 *   node scripts/sync-institution-from-production.js --code=043/CS/001 --from-file=backup.json
 */
console.log = (...args) => console.error(...args);
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const { importInstitutionPayload } = require("../src/services/institutionSyncService");

const DEFAULT_CODE = "043/CS/001";
const DEFAULT_REMOTE = "root@46.202.135.220";
const DEFAULT_CONTAINER = "imis_app";

function arg(name, fallback = "") {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split("=").slice(1).join("=") : fallback;
}

function resolveIdentityFile() {
  const explicit = arg("identity");
  if (explicit && fs.existsSync(explicit)) return explicit;
  const candidates = [
    path.join(process.env.USERPROFILE || "", ".ssh", "id_ed25519_imis"),
    path.join(process.env.USERPROFILE || "", ".ssh", "id_ed25519"),
    path.join(process.env.USERPROFILE || "", ".ssh", "id_rsa")
  ];
  return candidates.find((p) => fs.existsSync(p)) || "";
}

function parseJsonPayload(text) {
  const trimmed = String(text || "").trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("No JSON payload found in production response.");
  return JSON.parse(trimmed.slice(start, end + 1));
}

function runRemote(remote, container, identity, command) {
  const sshParts = identity
    ? ["ssh", "-i", identity, "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=accept-new", remote]
    : ["ssh", "-o", "StrictHostKeyChecking=accept-new", remote];
  return execSync(`${sshParts.join(" ")} ${JSON.stringify(`docker exec ${container} ${command}`)}`, {
    encoding: "utf8",
    maxBuffer: 80 * 1024 * 1024,
    shell: true
  });
}

function fetchFromProduction(code) {
  const remote = arg("remote", process.env.IMIS_PRODUCTION_SSH || DEFAULT_REMOTE);
  const container = arg("container", process.env.IMIS_CONTAINER || DEFAULT_CONTAINER);
  let institutionId = Number(arg("id", process.env.SYNC_INSTITUTION_ID || "0"));
  const identity = resolveIdentityFile();

  if (!institutionId) {
    const idText = runRemote(
      remote,
      container,
      identity,
      "node /app/scripts/find-wanyama-institution.js"
    );
    const parsed = parseJsonPayload(idText);
    const list = Array.isArray(parsed) ? parsed : [];
    const match =
      list.find((row) => String(row.institution_code || "").trim() === code) ||
      list.find((row) => String(row.institution_name || "").toLowerCase().includes("wanyama")) ||
      list[0];
    institutionId = Number(match?.id || 0);
    if (!institutionId) throw new Error(`Institution not found on production for code ${code}.`);
  }

  const tmp = `/tmp/imis-export-${Date.now()}.json`;
  try {
    runRemote(
      remote,
      container,
      identity,
      `node /app/scripts/export-institution-json.js --id=${institutionId} --out=${tmp}`
    );
    const json = runRemote(remote, container, identity, `cat ${tmp}`);
    try {
      runRemote(remote, container, identity, `rm -f ${tmp}`);
    } catch (_) {
      /* ignore cleanup errors */
    }
    return parseJsonPayload(json);
  } catch (err) {
    throw new Error(err.message || String(err));
  }
}

async function main() {
  const code = arg("code", process.env.SYNC_INSTITUTION_CODE || DEFAULT_CODE);
  const fromFile = arg("from-file");
  let payload;
  if (fromFile) {
    payload = parseJsonPayload(fs.readFileSync(path.resolve(fromFile), "utf8"));
  } else {
    console.log(`[IMIS] Pulling institution ${code} from production…`);
    payload = fetchFromProduction(code);
  }
  console.log("[IMIS] Importing into local database…");
  const result = await importInstitutionPayload(payload);
  console.log(JSON.stringify(result, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error("[IMIS] Sync failed:", err.message || err);
  process.exit(1);
});
