function buildExaminationSerial({ institutionCode, year, examSession, term }) {
  const yr = Number(year) || new Date().getFullYear();
  const sessionCode = String(examSession || "EXM")
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(0, 4)
    .toUpperCase() || "EXM";
  const termCode = String(term || "T1")
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(0, 3)
    .toUpperCase() || "T1";
  const inst = String(institutionCode || "0000")
    .replace(/\D/g, "")
    .padStart(4, "0")
    .slice(-4);
  return `${yr}/${sessionCode}/${termCode}/${inst}`;
}

function parseExaminationSerial(serial = "") {
  const parts = String(serial || "")
    .trim()
    .split("/")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 4) return null;
  return {
    year: parts[0],
    sessionCode: parts[1],
    termCode: parts[2],
    institutionCode: parts[3]
  };
}

module.exports = { buildExaminationSerial, parseExaminationSerial };
