#!/usr/bin/env node
"use strict";
require("dotenv").config();

const ports = [5080, 5081];

async function hit(port) {
  const url = `http://127.0.0.1:${port}/api/public/resource-library/filters`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    const text = await res.text();
    console.log(`port ${port}: ${res.status} ${text.length} bytes`);
    console.log(text.slice(0, 300));
  } catch (err) {
    console.log(`port ${port}: FAIL ${err.message}`);
  } finally {
    clearTimeout(timer);
  }
}

(async () => {
  for (const port of ports) await hit(port);
})();
