"use strict";



const { query } = require("../../../config/db");

const cacheService = require("../../cacheService");

const {

  buildInstitutionMeritReport,

  compactMeritReportForApi

} = require("../../institutionMeritReportService");

const MERIT_API_CACHE_TTL = Math.max(300, Number(process.env.MERIT_API_CACHE_TTL_SECONDS || 3600));
const meritPrewarmPending = new Set();

function meritApiCacheNamespace(institutionId) {
  return `merit_api_provisional:${Number(institutionId || 0)}`;
}

function meritApiCacheParts(institutionId, batchId, options = {}) {
  return {
    batch_id: Number(batchId || 0),
    grade: String(options.grade || "All").trim() || "All",
    stream: String(options.stream || "All").trim() || "All",
    final: Boolean(options.is_final)
  };
}

/** Background cache warm after marks save — fills server + API response cache. */
function scheduleMeritReportPrewarm(institutionId, batchId) {
  const iid = Number(institutionId || 0);
  const bid = Number(batchId || 0);
  if (!iid || !bid) return;
  const key = `${iid}:${bid}`;
  if (meritPrewarmPending.has(key)) return;
  meritPrewarmPending.add(key);
  setTimeout(() => {
    meritPrewarmPending.delete(key);
    void buildProvisionalMeritListReport(query, iid, bid, {
      preview_mode: true,
      skip_enhancements: true,
      skip_qr: true
    }).catch((err) => {
      console.warn("[merit_prewarm]", err?.message || err);
    });
  }, 800);
}



async function resolveBatchMeta(dbQuery, institutionId, batchId) {

  const rows = await (dbQuery || query)(

    `SELECT id, batch_number, academic_year, term, exam_session, grade, status

     FROM exam_batch_numbers WHERE institution_id=? AND id=? LIMIT 1`,

    [institutionId, batchId]

  );

  return rows[0] || null;

}



async function buildProvisionalMeritListReport(dbQuery, institutionId, batchId, options = {}) {

  const batch = await resolveBatchMeta(dbQuery, institutionId, batchId);

  if (!batch) return { error: "Batch not found", status: 404 };



  const forPdf = Boolean(options.persist_serial);

  if (!forPdf && !options.fresh) {
    const apiParts = meritApiCacheParts(institutionId, batchId, options);
    const cachedApi = await cacheService.get(meritApiCacheNamespace(institutionId), apiParts);
    if (cachedApi) return cachedApi;
  }

  const report = await buildInstitutionMeritReport(dbQuery, institutionId, {

    batch_number: batch.batch_number,

    batch_id: batchId,

    academic_year: batch.academic_year,

    term: batch.term,

    exam_type: batch.exam_session || options.exam_type || "End Term",

    grade: options.grade || "",

    stream: options.stream || "",

    fresh: Boolean(options.fresh),

    is_final: Boolean(options.is_final),

    document_type: "provisional",

    persist_serial: forPdf,

    skip_enhancements: !forPdf,

    skip_qr: !forPdf,

    preview_mode: !forPdf,

    ip: options.ip,

    user: options.user,

    scope: options.scope || { level: "institution", grade: null, stream: null, section: "general" }

  });



  if (report?.error) return report;

  const shaped = {

    ...report,

    batch_id: batchId,

    batch_status: batch.status,

    document_type: options.is_final ? "final" : "provisional"

  };

  return forPdf ? shaped : (() => {
    const compact = compactMeritReportForApi(shaped);
    if (!options.fresh) {
      void cacheService.set(
        meritApiCacheNamespace(institutionId),
        meritApiCacheParts(institutionId, batchId, options),
        compact,
        MERIT_API_CACHE_TTL
      );
    }
    return compact;
  })();
}



module.exports = {

  resolveBatchMeta,

  buildProvisionalMeritListReport,

  compactMeritReportForApi,

  scheduleMeritReportPrewarm

};

