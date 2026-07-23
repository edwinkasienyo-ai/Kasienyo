"use strict";

require("dotenv").config({ path: ".env.local" });
require("dotenv").config();

const { runEnterpriseAudit } = require("../src/services/enterpriseAuditService");

(async () => {
  const full = process.argv.includes("--full");
  const { runFullPlatformAudit } = require("../src/services/enterpriseAuditService");
  const report = full ? await runFullPlatformAudit() : await runEnterpriseAudit();
  // eslint-disable-next-line no-console
  console.log(JSON.stringify(report, null, 2));
  if (!report.production_ready) {
    // eslint-disable-next-line no-console
    console.warn("\n[enterprise-audit] production_ready=false — review recommendations.");
    process.exitCode = 1;
  }
})().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("[enterprise-audit] failed:", err.message || err);
  process.exitCode = 1;
});
