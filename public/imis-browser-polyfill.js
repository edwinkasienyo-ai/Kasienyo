/* Classic scripts: top-level var makes bare `global` resolve in other non-module files */
var global = typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : self;
(function () {
  var g = global;
  try {
    g.global = g;
  } catch (_) {
    if (typeof window !== "undefined") window.global = window;
  }
  g.process = g.process || { env: {} };
  if (typeof g.Buffer === "undefined") g.Buffer = g.Buffer || [];
  g.exports = g.exports || {};
  g.module = g.module || { exports: g.exports };
})();
