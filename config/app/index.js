"use strict";

module.exports = {
  name: process.env.APP_NAME || "THE-IMIS",
  env: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 5002),
  buildStamp: process.env.IIMS_BUILD_STAMP || "enterprise-layout",
  publicUrl: process.env.PUBLIC_URL || "",
  trustProxy: String(process.env.TRUST_PROXY || "1") === "1"
};
