/** CSP-safe exam v2 toggle (replaces inline script in dashboard.html). */
(function (global) {
  global.IMIS_EXAM_V2 = (function () {
    try {
      if (/[?&]exam_v2=0/i.test(global.location.search)) return false;
      if (/[?&]exam_v2=1/i.test(global.location.search)) return true;
      return global.localStorage.getItem("imis_exam_v2") !== "0";
    } catch (_) {
      return true;
    }
  })();
})(typeof window !== "undefined" ? window : globalThis);
