"use strict";

const { normalizeName } = require("../joelOminoPdfParser");

function diceSimilarity(a, b) {
  const sa = normalizeName(a);
  const sb = normalizeName(b);
  if (!sa || !sb) return 0;
  if (sa === sb) return 1;
  const bigrams = (s) => {
    const out = new Map();
    for (let i = 0; i < s.length - 1; i += 1) {
      const bg = s.slice(i, i + 2);
      out.set(bg, (out.get(bg) || 0) + 1);
    }
    return out;
  };
  const aMap = bigrams(sa);
  const bMap = bigrams(sb);
  let overlap = 0;
  aMap.forEach((count, bg) => {
    overlap += Math.min(count, bMap.get(bg) || 0);
  });
  const total = [...aMap.values()].reduce((s, n) => s + n, 0) + [...bMap.values()].reduce((s, n) => s + n, 0);
  return total ? (2 * overlap) / total : 0;
}

function confidenceFromRating(rating) {
  if (rating >= 0.85) return "High";
  if (rating >= 0.6) return "Medium";
  return "Low";
}

function matchLearners(extractedRows, roster) {
  const rosterNames = (roster || []).map((l) => l.full_name || l.name || "");
  return (extractedRows || []).map((row) => {
    const extractedName = String(row.extractedName || row.name || "").trim();
    let bestIdx = -1;
    let bestRating = 0;
    rosterNames.forEach((name, idx) => {
      const rating = diceSimilarity(extractedName, name);
      if (rating > bestRating) {
        bestRating = rating;
        bestIdx = idx;
      }
    });
    const matchedLearner = bestIdx >= 0 ? roster[bestIdx] : null;
    const confidence = confidenceFromRating(bestRating);
    const autoAssign = confidence !== "Low" && matchedLearner;
    return {
      extractedName,
      extractedValues: row.extractedValues || {},
      matchedLearnerId: autoAssign ? matchedLearner.id : null,
      matchedLearnerName: matchedLearner?.full_name || matchedLearner?.name || "",
      matchConfidence: confidence,
      matchScore: Number(bestRating.toFixed(3)),
      needsReview: confidence !== "High",
      admissionNumber: matchedLearner?.admission_number || null,
      grade: matchedLearner?.grade || matchedLearner?.form_name || null,
      stream: matchedLearner?.stream || null
    };
  });
}

module.exports = { matchLearners, diceSimilarity, confidenceFromRating };
