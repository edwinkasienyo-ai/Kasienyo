// PM2 ecosystem — Hostinger VPS 46.202.135.220 (2 vCPU / 8GB)
// instances: 4 = 2× CPU cores (I/O-bound Node); override with PM2_INSTANCES env
// Start: pm2 delete imis; pm2 start ecosystem.config.js --env production; pm2 save
const os = require("os");
const cpuCount = os.cpus().length || 2;
const instances = Number(process.env.PM2_INSTANCES) || Math.min(2, cpuCount);

module.exports = {
  apps: [
    {
      name: "imis",
      script: "src/server.js",
      exec_mode: "cluster",
      instances,
      watch: false,
      autorestart: true,
      max_memory_restart: "1200M",
      node_args: "--max-old-space-size=1024",
      exp_backoff_restart_delay: 1000,
      min_uptime: 30000,
      env: {
        NODE_ENV: "production",
        PORT: 5002,
        HOST: "0.0.0.0",
        FORCE_HTTPS: "true",
        ENABLE_CSP: "true",
        LOG_LEVEL: "error",
        DEBUG: "false",
        PM2_INSTANCES: String(instances),
        MYSQL_MAX_CONNECTIONS: "500",
        DB_CONNECTION_LIMIT: "0",
        DB_QUEUE_LIMIT: "0",
        SELF_HEALING_SCAN_MS: "300000",
        SECURITY_SSE_POLL_MS: "60000",
        DASHBOARD_LIVE_POLL_MS: "60000",
        IIMS_REDIS_ENABLED: "1",
        REDIS_URL: "redis://127.0.0.1:6379",
        REDIS_OP_TIMEOUT_MS: "3000",
        MERIT_REPORT_CACHE_TTL_SECONDS: "900",
        MERIT_SKIP_QR: "1",
        IMIS_SKIP_MODERATION_ON_SAVE: "1",
        IMIS_SKIP_COMPOSITE_ON_BULK: "1",
        IMIS_SKIP_TRAIL_ON_BULK: "1",
        IMIS_SKIP_MERIT_INVALIDATE_ON_PROCESS: "1",
        MERIT_SKIP_QR: "1"
      },
      env_production: {
        NODE_ENV: "production",
        PORT: 5002,
        HOST: "0.0.0.0",
        FORCE_HTTPS: "true",
        ENABLE_CSP: "true",
        LOG_LEVEL: "error",
        DEBUG: "false",
        PM2_INSTANCES: String(instances),
        MYSQL_MAX_CONNECTIONS: "500",
        DB_CONNECTION_LIMIT: "0",
        DB_QUEUE_LIMIT: "0",
        SELF_HEALING_SCAN_MS: "300000",
        SECURITY_SSE_POLL_MS: "60000",
        DASHBOARD_LIVE_POLL_MS: "60000",
        IIMS_REDIS_ENABLED: "1",
        REDIS_URL: "redis://127.0.0.1:6379",
        REDIS_OP_TIMEOUT_MS: "3000",
        MERIT_REPORT_CACHE_TTL_SECONDS: "900",
        MERIT_SKIP_QR: "1",
        IMIS_SKIP_MODERATION_ON_SAVE: "1",
        IMIS_SKIP_COMPOSITE_ON_BULK: "1",
        IMIS_SKIP_TRAIL_ON_BULK: "1",
        IMIS_SKIP_MERIT_INVALIDATE_ON_PROCESS: "1",
        MERIT_SKIP_QR: "1"
      },
      env_development: {
        NODE_ENV: "development",
        PORT: 5002,
        LOG_LEVEL: "info",
        IIMS_REDIS_ENABLED: "0",
        MERIT_REPORT_CACHE_TTL_SECONDS: "900",
        MERIT_SKIP_QR: "1",
        IMIS_SKIP_MODERATION_ON_SAVE: "1",
        IMIS_SKIP_COMPOSITE_ON_BULK: "1",
        IMIS_SKIP_TRAIL_ON_BULK: "1",
        IMIS_SKIP_MERIT_INVALIDATE_ON_PROCESS: "1",
        MERIT_SKIP_QR: "1"
      },
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",
      merge_logs: true,
      out_file: "./logs/imis.out.log",
      error_file: "./logs/imis.err.log",
      max_restarts: 15,
      kill_timeout: 12000,
      listen_timeout: 15000
    }
  ]
};
