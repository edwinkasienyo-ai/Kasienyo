"use strict";

const { Filter } = require("bad-words");

const filter = new Filter();

function checkText(text) {
  if (!text || typeof text !== "string") return { flagged: false, original: text || "" };
  const trimmed = text.trim();
  if (!trimmed) return { flagged: false, original: "" };
  return { flagged: filter.isProfane(trimmed), original: trimmed };
}

module.exports = { checkText };
