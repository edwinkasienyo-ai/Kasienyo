"use strict";

const { getCompositeEntryConfig } = require("../joelOminoLearningAreaGroups");

function parseSelectedComponents(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map((v) => String(v).trim()).filter(Boolean);
  return String(raw).split(",").map((v) => v.trim()).filter(Boolean);
}

function isSpecialCode(v) {
  const c = String(v ?? "").trim().toUpperCase();
  return c === "X" || c === "Y";
}

function validateMarkValue(val, max = 100) {
  if (isSpecialCode(val)) return { ok: true, value: String(val).toUpperCase(), special: true };
  const n = Number(val);
  if (!Number.isFinite(n)) return { ok: false, reason: "Not a number" };
  if (n < 0 || n > max) return { ok: false, reason: `Out of range (0–${max})` };
  return { ok: true, value: n, special: false };
}

function resolveSubjectStructure(learningArea, grade) {
  const cfg = getCompositeEntryConfig(learningArea, grade);
  if (!cfg) return { mode: "unified", components: [{ key: "unified", entryLa: learningArea, label: learningArea }] };
  return {
    mode: "structured",
    parentLa: cfg.parentLa || learningArea,
    components: (cfg.components || []).filter((c) => !c.total).map((c) => ({
      key: String(c.key || c.label || c.entryLa).toLowerCase(),
      entryLa: c.entryLa,
      label: c.label || c.entryLa
    }))
  };
}

function flattenExtractedValues(row, structure, selectedComponents) {
  const values = row.extractedValues || {};
  const selected = parseSelectedComponents(selectedComponents).map((s) => s.toLowerCase());
  const out = [];
  if (structure.mode === "unified") {
    const val = values.unified ?? values.mark ?? values.marks ?? values.tot ?? Object.values(values)[0];
    if (val != null) out.push({ entryLa: structure.components[0].entryLa, value: val, componentKey: "unified" });
    return out;
  }
  structure.components.forEach((comp) => {
    if (selected.length && !selected.includes(comp.key) && !selected.includes("both")) return;
    const val = values[comp.key]
      ?? values[comp.key.toUpperCase()]
      ?? values[comp.label?.toLowerCase?.()]
      ?? values[comp.entryLa?.toLowerCase?.()];
    if (val != null) out.push({ entryLa: comp.entryLa, value: val, componentKey: comp.key });
  });
  if (!out.length) {
    Object.entries(values).forEach(([k, v]) => {
      const comp = structure.components.find((c) => c.key === k || c.entryLa === k);
      out.push({ entryLa: comp?.entryLa || structure.parentLa || structure.components?.[0]?.entryLa, value: v, componentKey: k });
    });
  }
  return out;
}

function validateMarksAgainstSubjectConfig(matchedRows, opts = {}) {
  const learningArea = String(opts.learningArea || opts.learning_area || "").trim();
  const grade = opts.grade || "";
  const structure = resolveSubjectStructure(learningArea, grade);
  const selectedComponents = opts.selectedComponents;

  return (matchedRows || []).map((row) => {
    const markItems = flattenExtractedValues(row, structure, selectedComponents);
    const validatedMarks = markItems.map((item) => {
      const check = validateMarkValue(item.value);
      return {
        ...item,
        valid: check.ok,
        normalizedValue: check.ok ? check.value : null,
        specialCode: check.special ? check.value : null,
        validationError: check.ok ? null : check.reason
      };
    });
    const hasInvalid = validatedMarks.some((m) => !m.valid);
    const lowMatch = row.matchConfidence === "Low" || !row.matchedLearnerId;
    return {
      ...row,
      learningArea,
      parentLearningArea: structure.parentLa || learningArea,
      structureMode: structure.mode,
      componentLabels: structure.components.map((c) => c.label || c.entryLa),
      validatedMarks,
      needsReview: Boolean(row.needsReview || hasInvalid || lowMatch),
      canAutoApprove: !row.needsReview && !hasInvalid && !lowMatch && validatedMarks.length > 0
    };
  });
}

module.exports = {
  validateMarksAgainstSubjectConfig,
  resolveSubjectStructure,
  parseSelectedComponents,
  validateMarkValue
};
