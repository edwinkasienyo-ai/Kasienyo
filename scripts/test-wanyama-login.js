#!/usr/bin/env node
"use strict";
require("dotenv").config();
const http = require("http");

function post(path, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: Number(process.env.PORT || 5002),
        path,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(data)
        }
      },
      (res) => {
        let raw = "";
        res.on("data", (chunk) => { raw += chunk; });
        res.on("end", () => resolve({ status: res.statusCode, body: raw }));
      }
    );
    req.on("error", reject);
    req.write(data);
    req.end();
  });
}

(async () => {
  const login = await post("/api/auth/login", {
    username: "edwinonyango",
    password: "Wanyama@2026",
    institution_code: "043/CS/001",
    portal_role: "HEAD_OF_INSTITUTION"
  });
  console.log("login", login.status, login.body.slice(0, 500));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
