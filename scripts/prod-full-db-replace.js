#!/usr/bin/env node
/**
 * Local DB sanity check + mysqldump via Node stream (when mysql CLI not in PATH).
 * Usage: node scripts/prod-full-db-replace.js --check-local
 *        node scripts/prod-full-db-replace.js --export-local
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { spawn, execFileSync } = require("child_process");
const mysql = require("mysql2/promise");

const DB = process.env.DB_NAME || "iims_school_system";
const OUT_DIR = path.join(__dirname, "..", "backups");
const STAMP = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15).replace("T", "-");

async function getConn() {
  return mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASS || "",
    database: DB
  });
}

async function checkLocal() {
  const c = await getConn();
  const [[users]] = await c.query("SELECT COUNT(*) AS n FROM users");
  const [[inst]] = await c.query("SELECT COUNT(*) AS n FROM institutions");
  const [[learners]] = await c.query("SELECT COUNT(*) AS n FROM learners");
  const [sampleUsers] = await c.query(
    "SELECT id, username, full_name, role FROM users ORDER BY id LIMIT 20"
  );
  const [tables] = await c.query(
    `SELECT table_name, table_rows FROM information_schema.tables
     WHERE table_schema = ? ORDER BY table_name`,
    [DB]
  );
  await c.end();
  console.log(JSON.stringify({ users: users.n, institutions: inst.n, learners: learners.n, sampleUsers, tableCount: tables.length }, null, 2));
}

function findMysqldump() {
  const candidates = [
    process.env.MYSQLDUMP_PATH,
    "mysqldump",
    "C:\\Program Files\\MySQL\\MySQL Server 8.4\\bin\\mysqldump.exe",
    "C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysqldump.exe",
    "C:\\xampp\\mysql\\bin\\mysqldump.exe"
  ].filter(Boolean);
  for (const bin of candidates) {
    try {
      if (bin.includes("\\") || bin.includes("/")) {
        if (fs.existsSync(bin)) return bin;
      } else {
        execFileSync(bin, ["--version"], { stdio: "ignore" });
        return bin;
      }
    } catch (_) {
      /* try next */
    }
  }
  return null;
}

async function exportLocal() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const outFile = path.join(OUT_DIR, `local-export-${STAMP}.sql`);
  const dumpBin = findMysqldump();
  if (!dumpBin) {
    throw new Error("mysqldump not found — install MySQL client or set MYSQLDUMP_PATH");
  }
  const args = [
    `-h${process.env.DB_HOST || "127.0.0.1"}`,
    `-P${process.env.DB_PORT || 3306}`,
    `-u${process.env.DB_USER || "root"}`,
    "--single-transaction",
    "--routines",
    "--triggers",
    "--no-tablespaces",
    DB
  ];
  if (process.env.DB_PASS) args.splice(3, 0, `-p${process.env.DB_PASS}`);
  await new Promise((resolve, reject) => {
    const out = fs.createWriteStream(outFile);
    const proc = spawn(dumpBin, args, { stdio: ["ignore", "pipe", "pipe"] });
    proc.stdout.pipe(out);
    let err = "";
    proc.stderr.on("data", (d) => {
      err += d.toString();
    });
    proc.on("close", (code) => {
      if (code !== 0) reject(new Error(`mysqldump exit ${code}: ${err}`));
      else resolve();
    });
  });
  const stat = fs.statSync(outFile);
  const insertUsers = (fs.readFileSync(outFile, "utf8").match(/INSERT INTO `users`/g) || []).length;
  console.log(JSON.stringify({ outFile, bytes: stat.size, mb: (stat.size / 1048576).toFixed(2), insertUsersBlocks: insertUsers }, null, 2));
  return outFile;
}

async function main() {
  const arg = process.argv[2];
  if (arg === "--check-local") return checkLocal();
  if (arg === "--export-local") return exportLocal();
  console.log("Usage: --check-local | --export-local");
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
