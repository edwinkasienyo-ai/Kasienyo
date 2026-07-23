function escapePdfText(value = "") {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function parsePayload(description) {
  try {
    const parsed = JSON.parse(description || "");
    if (parsed && typeof parsed === "object") return parsed;
  } catch (_) {
    /* plain */
  }
  return { summary: description || "", fields: {} };
}

function linesForResource(row = {}) {
  const payload = parsePayload(row.description);
  const f = payload.fields || {};
  const type = String(row.resource_type || "Document");
  const header = [
    `THE IMIS — ${type}`,
    `Institution document`,
    `Title: ${row.title || "-"}`,
    `Grade/Form: ${row.grade || "-"}`,
    `Term: ${row.term || "-"}`,
    `Strand: ${row.strand || "-"}`,
    `Sub-strand: ${row.sub_strand || "-"}`,
    `Teacher: ${f.teacher_name || payload.teacher_name || "-"}`,
    ""
  ];
  const lower = type.toLowerCase();
  if (lower.includes("lesson plan")) {
    return header.concat([
      `Date: ${f.date || "-"}`,
      `Topic: ${f.topic || f.learning_area || "-"}`,
      "Objectives:",
      f.objectives || "-",
      "Activities:",
      f.activities || "-",
      "Resources:",
      f.resources || "-",
      "Assessment:",
      f.assessment || "-"
    ]);
  }
  if (lower.includes("scheme")) {
    return header.concat(["Objectives:", f.objectives || "-", "Weeks / coverage:", f.weeks_grid || payload.summary || "-"]);
  }
  if (lower.includes("lesson notes") || lower.includes("teacher notes")) {
    return header.concat([`Date: ${f.date || "-"}`, "Notes:", f.notes || payload.summary || "-"]);
  }
  if (lower.includes("record of work")) {
    return header.concat(["Record of work:", f.record || payload.summary || "-"]);
  }
  if (lower.includes("mark book")) {
    return header.concat([
      "Mark book register",
      f.record || payload.summary || "Learner marks grid — enter scores per learning area."
    ]);
  }
  if (lower.includes("assessment")) {
    return header.concat(["Assessment records:", f.record || payload.summary || "-"]);
  }
  if (lower.includes("observation")) {
    return header.concat(["Lesson observation:", f.record || payload.summary || "-"]);
  }
  if (lower.includes("portfolio")) {
    return header.concat(["Professional portfolio:", f.record || payload.summary || "-"]);
  }
  return header.concat([payload.summary || row.description || "No body text."]);
}

module.exports = { linesForResource, escapePdfText, parsePayload };
