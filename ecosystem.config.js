// PM2 ecosystem — Docker imis_app (2 vCPU / 8GB host)
// Override instances: PM2_INSTANCES=2 in docker-compose / .env
// Start (container): pm2-runtime ecosystem.config.js --env production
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
      max_memory_restart: process.env.PM2_MAX_MEMORY || "400M",
      node_args: process.env.NODE_MAX_OLD_SPACE || "--max-old-space-size=384",
      exp_backoff_restart_delay: 1000,
      min_uptime: "30s",
      restart_delay: 3000,
      kill_timeout: 5000,
      max_restarts: 10,
      env: {
        NODE_ENV: "production",
        PORT: 5002,
        HOST: "0.0.0.0",
        PM2_INSTANCES: String(instances),
        LOG_LEVEL: "error",
        DEBUG: "false",
        DB_CONNECTION_LIMIT: "30",
        MYSQL_MAX_CONNECTIONS: "120",
        IIMS_REDIS_ENABLED: "1",
        REDIS_OP_TIMEOUT_MS: "3000",
        MARKS_ENTRY_CACHE_TTL_SECONDS: "90",
        MERIT_REPORT_CACHE_TTL_SECONDS: "900",
        IMIS_SKIP_MODERATION_ON_SAVE: "1",
        IMIS_SKIP_COMPOSITE_ON_BULK: "1",
        IMIS_SKIP_TRAIL_ON_BULK: "1"
      },
      env_production: {
        NODE_ENV: "production",
        PORT: 5002,
        HOST: "0.0.0.0",
        PM2_INSTANCES: String(instances),
        LOG_LEVEL: "error",
        DEBUG: "false",
        DB_CONNECTION_LIMIT: "30",
        MYSQL_MAX_CONNECTIONS: "120",
        IIMS_REDIS_ENABLED: "1",
        REDIS_OP_TIMEOUT_MS: "3000",
        MARKS_ENTRY_CACHE_TTL_SECONDS: "90",
        MERIT_REPORT_CACHE_TTL_SECONDS: "900",
        IMIS_SKIP_MODERATION_ON_SAVE: "1",
        IMIS_SKIP_COMPOSITE_ON_BULK: "1",
        IMIS_SKIP_TRAIL_ON_BULK: "1"
      },
      log_date_format: "YYYY-MM-DD HH:mm:ss",
      merge_logs: true
    }
  ]
};
