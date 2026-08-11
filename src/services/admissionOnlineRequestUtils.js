"use strict";

function cleanValue(value) {
  return String(value ?? "").trim();
}

function parseOnlineAdmissionPayloadLearningAreas(payloadJson) {
  let payload = payloadJson;
  if (payload === null || payload === undefined) {
    return [];
  }
  if (typeof payload === "string") {
    try {
      payload = JSON.parse(payload);
    } catch (_) {
      return [];
    }
  }
  if (!payload || typeof payload !== "object") {
    return [];
  }
  const raw = payload.learning_areas ?? payload.learningAreas ?? [];
  return Array.isArray(raw)
    ? raw.map((item) => cleanValue(String(item))).filter(Boolean).slice(0, 36)
    : [];
}

function summarizeOnlineAdmissionLearningAreas(payloadJson) {
  return parseOnlineAdmissionPayloadLearningAreas(payloadJson).slice(0, 16).join(", ");
}

module.exports = {
  parseOnlineAdmissionPayloadLearningAreas,
  summarizeOnlineAdmissionLearningAreas
};
