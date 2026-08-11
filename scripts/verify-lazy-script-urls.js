"use strict";
/** HEAD-check every lazy script URL resolves (200). */
const http = require("http");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const loaderSrc = fs.readFileSync(path.join(__dirname, "../public/js/module-loader.js"), "utf8");
const dom = { head: { appendChild() {} }, addEventListener() {} };
const window = {
  location: { search: "" },
  localStorage: { getItem: () => null },
  document: dom,
  addEventListener() {}
};
vm.runInNewContext(loaderSrc, { window, document: dom });
const all = [...window.IMIS_MODULE_LOADER.EXAM_SCRIPTS, ...window.IMIS_MODULE_LOADER.CHART_SCRIPTS];

function head(urlPath) {
  return new Promise((resolve) => {
    http.get(`http://127.0.0.1:5080${urlPath.split("?")[0]}`, (res) => {
      res.resume();
      resolve(res.statusCode);
    }).on("error", () => resolve(0));
  });
}

(async () => {
  const bad = [];
  for (const src of all) {
    const code = await head(src);
    if (code !== 200) bad.push({ src, code });
  }
  console.log(JSON.stringify({ total: all.length, failed: bad }, null, 2));
  if (bad.length) process.exit(1);
})();
