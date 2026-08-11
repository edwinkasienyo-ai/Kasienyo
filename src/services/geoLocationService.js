"use strict";

const geoip = require("geoip-lite");

function lookup(ip) {
  if (!ip) return { country: null, city: null };
  const clean = String(ip).replace(/^::ffff:/, "").trim();
  if (!clean) return { country: null, city: null };
  const geo = geoip.lookup(clean);
  if (!geo) return { country: null, city: null };
  return { country: geo.country || null, city: geo.city || null };
}

module.exports = { lookup };
