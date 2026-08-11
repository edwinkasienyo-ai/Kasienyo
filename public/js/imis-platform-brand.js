(function (global) {
  "use strict";
  const PLATFORM_COMPANY_NAME = "Barrister Digital Solutions Limited";
  global.IMIS_PLATFORM_COMPANY_NAME = PLATFORM_COMPANY_NAME;
  global.isImisPlatformOperatorName = function isImisPlatformOperatorName(name) {
    const n = String(name || "").trim().toLowerCase();
    if (!n) return false;
    if (n.includes("the imis enterprise") || n.includes("imis enterprise limited")) return true;
    if (n.includes("mwendegu")) return true;
    return false;
  };
})(typeof window !== "undefined" ? window : global);
