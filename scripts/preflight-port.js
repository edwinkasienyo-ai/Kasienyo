"use strict";

/**
 * Quick bind test for IMIS listen port (Windows EACCES on reserved ranges e.g. 5002).
 * Does not start the full server — only checks Node can listen once.
 */
require("dotenv").config();
const net = require("net");

const host = String(process.env.HOST || process.env.LISTEN_HOST || "0.0.0.0").trim() || "0.0.0.0";
const startPort = Number(process.env.PORT || 5080);
const allowFallback = ["1", "true", "yes", "on"].includes(
  String(process.env.IIMS_PORT_FALLBACK || "1").trim().toLowerCase()
);
const maxAttempts = allowFallback ? 25 : 1;

function tryListen(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", (err) => resolve({ ok: false, port, code: err.code, message: err.message }));
    server.once("listening", () => {
      server.close(() => resolve({ ok: true, port }));
    });
    server.listen(port, host);
  });
}

(async () => {
  for (let i = 0; i < maxAttempts; i++) {
    const port = startPort + i;
    // eslint-disable-next-line no-await-in-loop
    const result = await tryListen(port);
    if (result.ok) {
      if (port !== startPort) {
        console.warn(
          `[preflight] Port ${startPort} not available (${result.code || "busy"}). Use PORT=${port} in .env or keep IIMS_PORT_FALLBACK=1.`
        );
      } else {
        console.log(`[preflight] Port OK ${host}:${port}`);
      }
      process.exit(0);
    }
    if (!allowFallback) {
      console.error(
        `\n[preflight] Cannot bind ${host}:${port} — ${result.code || "error"}: ${result.message || ""}\n` +
          (result.code === "EACCES"
            ? `  Windows reserved or blocked this port (common for 5080–5100 with Hyper-V/WSL).\n` +
              `  In .env set a free port, e.g.:\n` +
              `    PORT=8080\n` +
              `  Then: npm start\n`
            : `  Windows often blocks 5002 (Hyper-V/WSL). In .env set:\n` +
              `    PORT=8080\n` +
              `    IIMS_PORT_FALLBACK=1\n` +
              `  Then: npm start\n`)
      );
      process.exit(1);
    }
  }
  console.error(
    `[preflight] No free port in range ${startPort}-${startPort + maxAttempts - 1}` +
      ` (often EACCES — Windows reserved 5080–5100). Set PORT=8080 in .env and npm start again.`
  );
  process.exit(1);
})();
