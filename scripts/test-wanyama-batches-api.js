#!/usr/bin/env node
"use strict";
require("dotenv").config();
const http = require("http");

function get(path) {
  return new Promise((resolve, reject) => {
    http.get({ hostname: "127.0.0.1", port: Number(process.env.PORT || 5002), path }, (res) => {
      let raw = "";
      res.on("data", (c) => { raw += c; });
      res.on("end", () => resolve({ status: res.statusCode, body: raw }));
    }).on("error", reject);
  });
}

(async () => {
  const res = await get("/api/exam-engine/workflow/batches?institution_id=4&include_all_status=1");
  console.log("HTTP", res.status);
  console.log(res.body.slice(0, 2000));
})().catch((e) => { console.error(e); process.exit(1); });
