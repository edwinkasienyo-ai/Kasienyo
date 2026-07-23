"use strict";
/** Quick smoke test for result-database API mount. */
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
const http = require("http");

const port = Number(process.env.PORT || 5080);
const path = "/api/exam-engine/result-database/health";

http
  .get({ hostname: "127.0.0.1", port, path, timeout: 5000 }, (res) => {
    let body = "";
    res.on("data", (chunk) => {
      body += chunk;
    });
    res.on("end", () => {
      console.log(JSON.stringify({ status: res.statusCode, body: body.slice(0, 500) }, null, 2));
      process.exit(res.statusCode === 200 ? 0 : 1);
    });
  })
  .on("error", (err) => {
    console.error(JSON.stringify({ error: err.message, hint: "Start server with npm start first." }, null, 2));
    process.exit(1);
  });
