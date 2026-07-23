"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const { pathToFileURL } = require("url");

function envBrowserPaths() {
  const keys = ["CHROME_BIN", "CHROMIUM_PATH", "PUPPETEER_EXECUTABLE_PATH", "GOOGLE_CHROME_BIN"];
  const paths = [];
  for (const key of keys) {
    const value = String(process.env[key] || "").trim();
    if (value) paths.push(value);
  }
  return paths;
}

const BROWSER_PATHS = [
  ...envBrowserPaths(),
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "Google", "Chrome", "Application", "chrome.exe") : null,
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "Microsoft", "Edge", "Application", "msedge.exe") : null,
  "/usr/bin/google-chrome-stable",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium-browser",
  "/usr/bin/chromium",
  "/snap/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
].filter(Boolean);

function findBrowserBinary() {
  for (const p of BROWSER_PATHS) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function waitForFile(filePath, timeoutMs = 30000, intervalMs = 500) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      if (fs.existsSync(filePath) && fs.statSync(filePath).size > 0) {
        resolve(true);
        return;
      }
      if (Date.now() - started >= timeoutMs) {
        reject(new Error("Timed out waiting for PDF file."));
        return;
      }
      setTimeout(tick, intervalMs);
    };
    tick();
  });
}

function htmlToPdfBuffer(html, options = {}) {
  const browser = findBrowserBinary();
  if (!browser) {
    return Promise.reject(new Error("No headless browser found for PDF export (install chromium or set CHROME_BIN)."));
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "imis-merit-pdf-"));
  const htmlPath = path.join(tmpDir, "merit-report.html");
  const pdfPath = path.join(tmpDir, "merit-report.pdf");
  fs.writeFileSync(htmlPath, html, "utf8");

  const timeoutMs = Number(options.timeoutMs || 90000);

  const args = [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--disable-software-rasterizer",
    "--no-pdf-header-footer",
    "--run-all-compositor-stages-before-draw",
    "--virtual-time-budget=10000",
    `--print-to-pdf=${path.resolve(pdfPath)}`,
    pathToFileURL(path.resolve(htmlPath)).href
  ];

  return new Promise((resolve, reject) => {
    const proc = spawn(browser, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    proc.stderr.on("data", (chunk) => { stderr += chunk.toString(); });
    proc.on("error", (err) => {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) { /* noop */ }
      reject(err);
    });
    proc.on("close", (code) => {
      const cleanup = () => {
        try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) { /* noop */ }
      };
      if (code !== 0 && (!fs.existsSync(pdfPath) || fs.statSync(pdfPath).size === 0)) {
        cleanup();
        reject(new Error(`Browser PDF export failed (exit ${code}): ${stderr.slice(0, 500) || "unknown error"}`));
        return;
      }
      waitForFile(pdfPath, timeoutMs)
        .then(() => {
          const buf = fs.readFileSync(pdfPath);
          cleanup();
          resolve(buf);
        })
        .catch((err) => {
          cleanup();
          reject(err);
        });
    });
  });
}

module.exports = { htmlToPdfBuffer, findBrowserBinary };
