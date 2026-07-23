"use strict";

/** Minimum years institution recycle/archive entries remain visible to institution staff. */
const INSTITUTION_RECYCLE_RETENTION_YEARS = Number(
  process.env.INSTITUTION_RECYCLE_RETENTION_YEARS || 5
);

/** Minimum years all deleted records remain in Super/System Developer archives. */
const ENTERPRISE_RECYCLE_RETENTION_YEARS = Number(
  process.env.ENTERPRISE_RECYCLE_RETENTION_YEARS || process.env.RECYCLE_BIN_RETENTION_YEARS || 15
);

/** Physical purge of recycle rows is disabled — records are retained per policy. */
const ALLOW_RECYCLE_PHYSICAL_PURGE = String(process.env.ALLOW_RECYCLE_PHYSICAL_PURGE || "false").toLowerCase() === "true";

module.exports = {
  INSTITUTION_RECYCLE_RETENTION_YEARS,
  ENTERPRISE_RECYCLE_RETENTION_YEARS,
  ALLOW_RECYCLE_PHYSICAL_PURGE
};
