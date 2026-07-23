"use strict";
const http = require("http");
const port = Number(process.argv[2] || 5080);
http.get(`http://127.0.0.1:${port}/dashboard.html`, (r) => {
  let d = "";
  r.on("data", (c) => { d += c; });
  r.on("end", () => {
    console.log("port", port, "status", r.statusCode);
    console.log("footer", (d.match(/dashboardFooterBuildChip[^>]*>([^<]+)/) || [])[1]);
    console.log("dashboard.js", (d.match(/dashboard\.js\?v=[^\s"]+/) || [])[0]);
    console.log("parent.js", (d.match(/dashboard-parent\.js\?v=[^\s"]+/) || [])[0]);
    console.log("shared.js", (d.match(/dashboard-v2-shared\.js\?v=[^\s"]+/) || [])[0]);
  });
}).on("error", (e) => console.error("ERR", e.message));
