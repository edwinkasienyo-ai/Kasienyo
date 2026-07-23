#!/usr/bin/env node
"use strict";

const { spawn, execSync } = require("child_process");
const path = require("path");

require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const ROOT = path.join(__dirname, "..");
const SERVER = path.join(ROOT, "src", "server.js");
const PORT = Number(process.env.PORT || 5080);
const EXTRA_PORTS = [PORT, PORT + 1, 5002];

function getListeningPids(port) {
  const pids = new Set();
  if (process.platform === "win32") {
    try {
      const out = execSync(`netstat -ano | findstr :${port}`, {
        encoding: "utf8",
        stdio: ["pipe", "pipe", "ignore"]
      });
      const portRe = new RegExp(`:${port}\\s`);
      for (const line of out.split(/\r?\n/)) {
        if (!line.includes("LISTENING") || !portRe.test(line)) continue;
        const parts = line.trim().split(/\s+/);
        const pid = parts[parts.length - 1];
        if (pid && /^\d+$/.test(pid) && pid !== "0") pids.add(pid);
      }
    } catch {
      // port free or netstat unavailable
    }
  } else {
    try {
      const out = execSync(`lsof -nP -iTCP:${port} -sTCP:LISTEN -t`, {
        encoding: "utf8",
        stdio: ["pipe", "pipe", "ignore"]
      });
      for (const pid of out.split(/\r?\n/)) {
        if (pid.trim()) pids.add(pid.trim());
      }
    } catch {
      // port free or lsof unavailable
    }
  }
  return [...pids];
}

function killPid(pid) {
  const pidNum = String(pid).trim();
  if (!/^\d+$/.test(pidNum) || pidNum === "0") return false;
  if (process.platform === "win32") {
    const attempts = [
      `taskkill /F /T /PID ${pidNum}`,
      `taskkill /F /PID ${pidNum}`
    ];
    for (const cmd of attempts) {
      try {
        execSync(cmd, { stdio: "ignore", windowsHide: true });
        // eslint-disable-next-line no-console
        console.log(`[restart] Killed PID ${pidNum}`);
        return true;
      } catch {
        // try next method
      }
    }
    try {
      execSync(
        `powershell -NoProfile -Command "Stop-Process -Id ${pidNum} -Force -ErrorAction Stop"`,
        { stdio: "ignore", windowsHide: true }
      );
      // eslint-disable-next-line no-console
      console.log(`[restart] Killed PID ${pidNum} (Stop-Process)`);
      return true;
    } catch {
      // eslint-disable-next-line no-console
      console.warn(`[restart] Could not kill PID ${pidNum} (try running as Administrator)`);
      return false;
    }
  }
  try {
    execSync(`kill -9 ${pidNum}`, { stdio: "ignore" });
    // eslint-disable-next-line no-console
    console.log(`[restart] Killed PID ${pidNum}`);
    return true;
  } catch {
    // eslint-disable-next-line no-console
    console.warn(`[restart] Could not kill PID ${pidNum}`);
    return false;
  }
}

function waitForPortRelease(port, attempts = 5) {
  for (let i = 0; i < attempts; i += 1) {
    if (!getListeningPids(port).length) return true;
    if (process.platform === "win32") {
      execSync("ping -n 2 127.0.0.1 >nul", { stdio: "ignore", shell: true });
    } else {
      execSync("sleep 1", { stdio: "ignore" });
    }
  }
  return !getListeningPids(port).length;
}

function freePort(port) {
  const pids = getListeningPids(port);
  if (!pids.length) {
    // eslint-disable-next-line no-console
    console.log(`[restart] Port ${port} is free`);
    return true;
  }
  // eslint-disable-next-line no-console
  console.log(`[restart] Port ${port} held by PID(s): ${pids.join(", ")}`);
  for (const pid of pids) killPid(pid);
  const released = waitForPortRelease(port);
  if (!released) {
    const remaining = getListeningPids(port);
    // eslint-disable-next-line no-console
    console.warn(
      `[restart] Port ${port} still in use by PID(s): ${remaining.join(", ") || "unknown"}`
    );
  }
  return released;
}

for (const port of EXTRA_PORTS) {
  freePort(port);
}

const child = spawn(process.execPath, [SERVER], {
  stdio: "inherit",
  env: process.env,
  cwd: ROOT
});

child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 0);
});
