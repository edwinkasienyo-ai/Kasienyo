"use strict";
/** Phase 1 smoke — module loader + script globals (no browser). */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..");
const loaderSrc = fs.readFileSync(path.join(ROOT, "public/js/module-loader.js"), "utf8");

const dom = {
  head: { appendChild() {} },
  addEventListener() {}
};
const window = {
  location: { search: "" },
  localStorage: { getItem: () => null, setItem() {} },
  addEventListener: dom.addEventListener.bind(dom),
  document: dom
};
vm.runInNewContext(loaderSrc, { window, document: dom });

if (!window.IMIS_MODULE_LOADER) throw new Error("IMIS_MODULE_LOADER missing");
if (window.IMIS_MODULE_LOADER.EXAM_SCRIPTS.length !== 56) {
  throw new Error(`Expected 56 exam scripts, got ${window.IMIS_MODULE_LOADER.EXAM_SCRIPTS.length}`);
}
if (!window.IMIS_MODULE_LOADER.lazyLoadingEnabled()) throw new Error("lazy should default on");
const w2 = { location: { search: "?lazy=0" }, localStorage: { getItem: () => null }, document: dom, addEventListener() {} };
w2.window = w2;
vm.runInNewContext(loaderSrc, { window: w2, document: dom });
if (w2.IMIS_MODULE_LOADER.lazyLoadingEnabled()) throw new Error("lazy=0 should disable");
console.log("module-loader smoke OK", window.IMIS_MODULE_LOADER.EXAM_SCRIPTS.length, "exam scripts");
