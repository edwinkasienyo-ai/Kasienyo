"use strict";

const batchFmt = require("../../utils/batchNumberFormat");

const JOEL_INSTITUTION_ID = 3;
const WANYAMA_INSTITUTION_ID = 4;

/** Institution-coded batch numbers (042-CS-001-26-27-02-A-ET-SEL or 042/CS/001-A-…). */
function isInstitutionCodedBatch(batchNumber) {
  const bn = String(batchNumber || "").trim();
  if (!bn) return false;
  if (/\/CS\/001-[A-Z]-\d{2}-\d{2}-/i.test(bn)) return true;
  if (/\d{3}-CS-001-\d{2}-\d{2}-(0[1-3])-[A-Z]{1,3}-/i.test(bn)) return true;
  return false;
}

/** One visible batch per examination slot — Joel Omino (4) + Wanyama (1). */
const JOEL_CANONICAL_SLOTS = Object.freeze([
  { key: "t1_et", ids: [57], suffixes: ["26-27-01-ET-ALL"] },
  { key: "t2_hs", ids: [32], suffixes: ["26-27-02-HS-G9", "26-27-02-HS-9"] },
  { key: "t2_mt", ids: [84], suffixes: ["26-27-02-MT-ALL"] },
  { key: "t2_et", ids: [56], suffixes: ["26-27-02-ET-SEL"] }
]);

const WANYAMA_CANONICAL_SLOTS = Object.freeze([
  { key: "et_g789", ids: [58], suffixes: ["26-27-02-ET-G789", "26-27-02-ET-SEL"] }
]);

function batchMatchesSuffix(batchNumber, suffixes) {
  const bn = String(batchNumber || "").trim();
  if (!bn) return false;
  const compact = batchFmt.compactBatchNumber(bn, "") || bn;
  return suffixes.some((s) => {
    const sig = String(s || "").trim();
    return bn.includes(sig) || compact.includes(sig) || bn.endsWith(sig);
  });
}

function scoreBatch(batch) {
  let s = 0;
  const bn = String(batch.batch_number || "");
  if (isInstitutionCodedBatch(bn)) s += 10000;
  else s -= 50000;
  if (/042\/CS\/001|042-CS-001/i.test(bn)) s += 1000;
  if (/043\/CS\/001|043-CS-001/i.test(bn)) s += 1000;
  if (Number(batch.learners_with_marks || batch.marks_count || 0) > 0) s += 100;
  if (Number(batch.registrations || 0) > 0) s += 50;
  if (String(batch.status || "").toLowerCase() === "active") s += 10;
  s += Number(batch.id || 0) / 10000;
  return s;
}

function pickBestForSlot(candidates) {
  const coded = (candidates || []).filter((b) => isInstitutionCodedBatch(b.batch_number));
  const pool = coded.length ? coded : candidates;
  if (!pool?.length) return null;
  return [...pool].sort((a, b) => scoreBatch(b) - scoreBatch(a))[0];
}

function filterCanonicalBatches(institutionId, batches) {
  const inst = Number(institutionId);
  const rows = Array.isArray(batches) ? batches : [];
  if (inst === JOEL_INSTITUTION_ID) {
    const kept = [];
    for (const slot of JOEL_CANONICAL_SLOTS) {
      const pool = rows.filter((b) => {
        if (!isInstitutionCodedBatch(b.batch_number) && !slot.ids.includes(Number(b.id))) return false;
        if (slot.ids.includes(Number(b.id))) return true;
        return batchMatchesSuffix(b.batch_number, slot.suffixes);
      });
      const best = pickBestForSlot(pool);
      if (best) kept.push(best);
    }
    return kept;
  }
  if (inst === WANYAMA_INSTITUTION_ID) {
    const kept = [];
    for (const slot of WANYAMA_CANONICAL_SLOTS) {
      const pool = rows.filter((b) => {
        if (!isInstitutionCodedBatch(b.batch_number) && !slot.ids.includes(Number(b.id))) return false;
        if (slot.ids.includes(Number(b.id))) return true;
        return batchMatchesSuffix(b.batch_number, slot.suffixes);
      });
      const best = pickBestForSlot(pool);
      if (best) kept.push(best);
    }
    return kept.length ? kept : rows.filter((b) => isInstitutionCodedBatch(b.batch_number)).slice(0, 1);
  }
  return rows.filter((b) => isInstitutionCodedBatch(b.batch_number));
}

module.exports = {
  filterCanonicalBatches,
  isInstitutionCodedBatch,
  JOEL_CANONICAL_SLOTS,
  WANYAMA_CANONICAL_SLOTS,
  JOEL_INSTITUTION_ID,
  WANYAMA_INSTITUTION_ID
};
