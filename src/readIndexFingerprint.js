const fs = require("fs");
const path = require("path");
const { resolvePublicRoot } = require("../config/paths");

/**
 * Reads markers from disk on startup so /api/build-info and the banner match THIS cwd's public/.
 */
function readPublicIndexFingerprint() {
  try {
    const htmlPath = path.join(resolvePublicRoot(), "index.html");
    const text = fs.readFileSync(htmlPath, "utf8");
    const rev = (text.match(/STEP1_IDX_REV=(\d+)/) || [])[1] || null;
    const cssV = (text.match(/styles\.css\?v=(\d+)/) || [])[1] || null;
    return {
      step1_index_rev: rev ? Number(rev) : null,
      styles_css_query_v: cssV ? Number(cssV) : null
    };
  } catch (_) {
    return { step1_index_rev: null, styles_css_query_v: null };
  }
}

function readPublicDashboardFingerprint() {
  try {
    const jsPath = path.join(resolvePublicRoot(), "dashboard.js");
    const htmlPath = path.join(resolvePublicRoot(), "dashboard.html");
    const js = fs.readFileSync(jsPath, "utf8");
    const html = fs.readFileSync(htmlPath, "utf8");
    const bundle = (js.match(/CLIENT_UI_BUNDLE_ID\s*=\s*"([^"]+)"/) || [])[1] || null;
    const jsV = (html.match(/\/dashboard\.js\?v=([^"'&\s]+)/) || [])[1] || null;
    const cssV = (html.match(/styles\.css\?v=([^"'&\s]+)/) || [])[1] || null;
    return {
      dash_bundle_id: bundle,
      dashboard_js_query_v: jsV,
      dashboard_styles_css_query_v: cssV
    };
  } catch (_) {
    return {
      dash_bundle_id: null,
      dashboard_js_query_v: null,
      dashboard_styles_css_query_v: null
    };
  }
}

module.exports = {
  readPublicIndexFingerprint,
  readPublicDashboardFingerprint
};
