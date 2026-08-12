/* IMIS dashboard asset revision — auto-reload when deploy rev changes */
(function (g) {
  try {
    g.global = g;
  } catch (_) {
    if (typeof window !== "undefined") window.global = window;
  }
  var expected = global.IMIS_DASHBOARD_BUNDLE_REV || "rev639-dash-cache-unblock";
  var k = "imis_dashboard_asset_rev";
  try {
    var prev = g.sessionStorage.getItem(k);
    if (prev && prev !== expected) {
      g.sessionStorage.setItem(k, expected);
      g.location.reload();
      return;
    }
    g.sessionStorage.setItem(k, expected);
  } catch (_) { /* ignore */ }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : self);
