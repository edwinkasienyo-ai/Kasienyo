const mysql = require("mysql2/promise");
const os = require("os");

const dbHost = process.env.DB_HOST || process.env.DATABASE_HOST || "127.0.0.1";
const dbUser = process.env.DB_USER || "root";
const dbPass = process.env.DB_PASS || "";
const dbName = process.env.DB_NAME || "iims_school_system";
const requestedPort = Number(process.env.DB_PORT || 3306);

let activePool = null;
let activePort = null;

function resolveConnectionLimit() {
  const explicit = Number(process.env.DB_CONNECTION_LIMIT || 0);
  if (explicit > 0) return explicit;
  const mysqlMax = Math.max(50, Number(process.env.MYSQL_MAX_CONNECTIONS || 100));
  const workers = Math.max(1, Number(process.env.PM2_INSTANCES || os.cpus().length || 2));
  // Reserve ~8% of MySQL max_connections for admin/replication; split remainder across workers.
  // Example: max_connections=100, PM2×2 → ~46 per worker (92 total), ~8 headroom.
  return Math.max(20, Math.floor((mysqlMax * 0.92) / workers));
}

function buildPoolConfig(port) {
  return {
    host: dbHost,
    user: dbUser,
    password: dbPass,
    database: dbName,
    port: Number(port),
    waitForConnections: true,
    connectionLimit: resolveConnectionLimit(),
    queueLimit: Math.max(0, Number(process.env.DB_QUEUE_LIMIT ?? 0)),
    connectTimeout: Math.max(5000, Number(process.env.DB_CONNECT_TIMEOUT || 10000)),
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
    charset: "utf8mb4",
    timezone: process.env.DB_TIMEZONE || "+03:00",
    multipleStatements: false
  };
}

async function resolvePool() {
  if (activePool) return activePool;

  const allowPortFallback = process.env.DB_ALLOW_PORT_FALLBACK === "1";
  const candidatePorts = allowPortFallback
    ? [...new Set([requestedPort, 3307, 3306].filter((value) => Number.isFinite(value) && value > 0))]
    : [requestedPort];
  const errors = [];

  for (const port of candidatePorts) {
    const candidatePool = mysql.createPool(buildPoolConfig(port));
    try {
      await candidatePool.query("SELECT 1");
      activePool = candidatePool;
      activePort = port;
      console.log(
        `[IIMS][DB] Connection pool ready on ${dbHost}:${port} — limit ${buildPoolConfig(port).connectionLimit}`
      );
      if (port !== requestedPort) {
        console.warn(
          `[IIMS][DB] Requested DB_PORT=${requestedPort} unavailable. Connected using fallback port ${port}.`
        );
      } else if (!allowPortFallback) {
        console.log(
          `[IIMS][DB] Single-port mode (DB_ALLOW_PORT_FALLBACK≠1). All exam data uses ${dbHost}:${port}. See docs/EXAM_DB_CONNECTION.md`
        );
      }
      return activePool;
    } catch (error) {
      errors.push(`port ${port}: ${error.message}`);
      try {
        await candidatePool.end();
      } catch (_) {
        // Ignore pool close failures during fallback attempts.
      }
    }
  }

  const hint = allowPortFallback
    ? ""
    : " Set DB_ALLOW_PORT_FALLBACK=1 only for local dev when Docker MySQL (3307) is the target.";
  throw new Error(
    `Unable to connect to MySQL on ${dbHost}. Tried ports: ${candidatePorts.join(", ")}. ${errors.join(" | ")}${hint}`
  );
}

async function query(sql, params = []) {
  const pool = await resolvePool();
  const safeParams = Array.isArray(params)
    ? params.map((value) => {
      if (value === undefined) return null;
      if (typeof value === "number" && !Number.isFinite(value)) return 0;
      return value;
    })
    : [];
  const maxRetries = Math.max(0, Number(process.env.DB_TRANSIENT_RETRY_MAX || 2));
  const baseBackoffMs = Math.max(50, Number(process.env.DB_TRANSIENT_RETRY_BASE_MS || 180));
  let attempt = 0;
  // Retry only transient DB transport/runtime failures.
  // SQL/data errors should fail fast.
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      const [rows] = await pool.execute(sql, safeParams);
      return rows;
    } catch (error) {
      const code = String(error?.code || "");
      const transient = new Set([
        "PROTOCOL_CONNECTION_LOST",
        "ECONNRESET",
        "ETIMEDOUT",
        "EPIPE",
        "PROTOCOL_SEQUENCE_TIMEOUT",
        "ER_LOCK_WAIT_TIMEOUT",
        "ER_LOCK_DEADLOCK"
      ]);
      if (!transient.has(code) || attempt >= maxRetries) {
        throw error;
      }
      const wait = baseBackoffMs * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, wait));
      attempt += 1;
    }
  }
}

module.exports = {
  get pool() {
    return activePool;
  },
  get activePort() {
    return activePort;
  },
  query
};
