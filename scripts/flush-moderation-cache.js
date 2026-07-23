#!/usr/bin/env node
"use strict";
require("dotenv").config();
const cacheService = require("../src/services/cacheService");
const meritSvc = require("../src/services/institutionMeritReportService");

async function main() {
  await cacheService.delPrefix("exam_moderation").catch(() => null);
  const instId = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
  if (typeof meritSvc.invalidateInstitutionMeritReportCache === "function") {
    await meritSvc.invalidateInstitutionMeritReportCache(instId);
  } else {
    await cacheService.delPrefix("imis:merit-report").catch(() => null);
  }
  console.log("exam_moderation + merit report cache flushed");
  process.exit(0);
}

main().catch((e) => {
  console.error(e?.message || e);
  process.exit(1);
});
