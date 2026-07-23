"use strict";

const path = require("path");
const {
  getMeritDocumentVerification,
  hashReportData
} = require("../src/services/meritDocumentSerialService");
const { generate: generateMeritList } = require("../src/services/meritListService");

function mountMeritVerifyRoutes(app, deps) {
  const { query, asyncHandler } = deps;

  app.get(
    "/verify/:serial",
    (req, res) => {
      const file = path.join(__dirname, "..", "public", "verify-merit.html");
      res.sendFile(file, (err) => {
        if (err) res.status(404).send("Verification page unavailable.");
      });
    }
  );

  app.get(
    "/api/verify/:serial",
    asyncHandler(async (req, res) => {
      const serial = String(req.params.serial || "").trim();
      if (!serial) return res.status(400).json({ error: "Serial number required." });
      const record = await getMeritDocumentVerification(query, serial);
      if (!record) {
        return res.status(404).json({
          error: "Document not found.",
          serial_no: serial,
          status: "NOT_FOUND"
        });
      }
      let hash_match = null;
      let live_hash = null;
      if (record.institution_id && record.batch_number) {
        try {
          const scopeLevel = String(record.scope_level || "institution").toLowerCase();
          const liveScope = {
            level: scopeLevel,
            grade: record.scope_grade,
            stream: record.scope_stream,
            learnerId: record.scope_learner_id || null
          };
          const liveReport = await generateMeritList(query, record.institution_id, liveScope, {
            batch_number: record.batch_number,
            admissionNo: record.scope_admission || "",
            learnerName: record.payload?.learner_name || ""
          });
          if (liveReport && !liveReport.error) {
            live_hash = hashReportData(liveReport);
            hash_match = live_hash === record.data_hash;
          }
        } catch (_) { /* optional live hash */ }
      }
      res.json({
        serial_no: record.serial_no,
        status: record.status,
        superseded_by_serial: record.superseded_by_serial,
        institution: record.institution,
        batch_number: record.batch_number,
        academic_year: record.academic_year,
        term: record.term,
        exam_type: record.exam_type,
        scope: {
          level: record.scope_level,
          grade: record.scope_grade,
          stream: record.scope_stream,
          admission: record.scope_admission
        },
        generated_at: record.generated_at,
        printed_by: record.generated_by_name,
        printed_by_role: record.generated_by_role,
        print_ip: record.print_ip,
        system_status: record.system_status,
        data_hash: record.data_hash,
        live_hash,
        hash_match,
        hash_verified: hash_match === true,
        payload: record.payload,
        verify: true
      });
    })
  );

  return app;
}

module.exports = { mountMeritVerifyRoutes, hashReportData };
