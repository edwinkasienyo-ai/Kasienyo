/**

 * IMIS Learners Assessment Report — MoE summative report (rev531-v2).

 */

(function (global) {

  const REV = "rev548-v1";

  const CSS_HREF = "/css/imis-exam-script-report.css";



  function esc(t) {

    const d = document.createElement("div");

    d.textContent = String(t ?? "");

    return d.innerHTML;

  }



  function formatIdField(val) {

    const v = String(val ?? "").trim();

    return v || ".................................";

  }



  function resolveAuthToken() {

    if (typeof global.getDashboardAuthToken === "function") return global.getDashboardAuthToken();

    try {

      return localStorage.getItem("imis_token")

        || localStorage.getItem("token")

        || sessionStorage.getItem("imis_token")

        || "";

    } catch (_) {

      return "";

    }

  }



  function downloadBlobFile(blob, filename) {

    const a = document.createElement("a");

    a.href = URL.createObjectURL(blob);

    a.download = filename;

    document.body.appendChild(a);

    a.click();

    a.remove();

    URL.revokeObjectURL(a.href);

    return true;

  }



  function printHtmlViaIframe(html, title) {

    const iframe = document.createElement("iframe");

    iframe.setAttribute("aria-hidden", "true");

    iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none";

    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;

    if (!doc) {

      iframe.remove();

      return false;

    }

    doc.open();

    doc.write(html);

    doc.close();

    const triggerPrint = () => {

      setTimeout(() => {

        try {

          iframe.contentWindow.document.title = "\u00A0";

          iframe.contentWindow?.focus();

          iframe.contentWindow?.print();

        } catch (_) { /* noop */ }

        setTimeout(() => iframe.remove(), 1200);

      }, 400);

    };

    iframe.onload = triggerPrint;

    triggerPrint();

    return true;

  }



  function assessmentColumns(script) {

    if (Array.isArray(script.assessments) && script.assessments.length) return script.assessments;

    return [

      { key: "a1", label: "1st Assessment" },

      { key: "a2", label: "2nd Assessment" },

      { key: "a3", label: "3rd Assessment" }

    ];

  }



  function renderSingleCopy(script, copyLabel) {

    const h = script.header || {};

    const l = script.learner || {};

    const inst = script.institution || {};

    const slots = assessmentColumns(script);

    const rows = script.learningAreas || [];



    const assessHeads = slots.map((s) => `<th colspan="3">${esc(s.label)}</th>`).join("");

    const assessSub = slots.map(() => "<th>Score</th><th>PTS</th><th>Comments</th>").join("");



    const bodyRows = rows.map((row) => {

      const byKey = {};

      (row.assessments || []).forEach((a) => { byKey[a.key] = a; });

      const cells = slots.map((s) => {

        const hit = byKey[s.key] || {};

        const score = hit.score !== "" && hit.score != null ? hit.score : "—";
        const pts = hit.points !== "" && hit.points != null ? hit.points : "—";

        return `<td class="scr-score">${esc(score)}</td><td class="scr-score">${esc(pts)}</td><td class="scr-comment">${esc(hit.comment || "—")}</td>`;

      }).join("");

      return `<tr><td class="scr-la">${esc(row.learning_area)}</td>${cells}</tr>`;

    }).join("");



    const rubric = (script.rubricKey || []).map((r) =>

      `<div class="scr-rubric-item"><strong>${r.score}</strong> — ${esc(r.code)} — ${esc(r.label)}</div>`

    ).join("");



    const band8 = script.band8Key || [];

    const band8Html = band8.length

      ? band8.map((b) => `<span class="scr-band8"><strong>${esc(b.code)}</strong> ${esc(b.range)}</span>`).join("")

      : "";



    const avgCells = slots.map((s, i) => {

      if (i === 0) {

        return `<td colspan="3"><strong>${esc(script.averageScore ?? "—")}</strong>${script.averageBand ? ` (${esc(script.averageBand)})` : ""}</td>`;

      }

      return `<td colspan="3">—</td>`;

    }).join("");



    const assessmentNo = formatIdField(l.assessment_no ?? l.assessment_number);

    const upiNo = formatIdField(l.upi ?? l.upi_number);

    const linNo = formatIdField(l.lsin ?? l.lin);



    return `

<div class="scr-page" data-copy="${esc(copyLabel)}">

  <div class="scr-copy-label">${esc(copyLabel)}</div>

  <div class="scr-ministry">${esc(h.ministry || "MINISTRY OF EDUCATION")}</div>

  <div class="scr-dept">${esc(h.department || "STATE DEPARTMENT FOR BASIC EDUCATION")}</div>

  <div class="scr-title">${esc(h.title || "SCHOOL TERM SUMMATIVE REPORT")}</div>

  <div class="scr-school-block">

    <div class="scr-field"><span>Name of the learner:</span> <strong>${esc(l.name)}</strong></div>

    <div class="scr-field"><span>Name of the school:</span> <strong>${esc(l.school || inst.name)}</strong></div>

    <div class="scr-field scr-field-inline">

      <span>Grade:</span> <strong>${esc(l.grade)}</strong>

      <span>Term:</span> <strong>${esc(l.term)}</strong>

      <span>Academic Year:</span> <strong>${esc(l.year)}</strong>

      <span>Stream:</span> <strong>${esc(l.stream || "—")}</strong>

    </div>

    <div class="scr-field scr-id-row">

      <span>Assessment No</span> <strong>${esc(assessmentNo)}</strong>

      <span class="scr-id-gap">UPI No</span> <strong>${esc(upiNo)}</strong>

      <span class="scr-id-gap">Learners Identification No (LIN)</span> <strong>${esc(linNo)}</strong>

    </div>

    <div class="scr-field"><span>Facilitator's name:</span> <strong>${esc(l.facilitator || "Class Teacher")}</strong></div>

    <div class="scr-field scr-batch"><span>Batch No:</span> <strong>${esc(script.batch_number || script.exam?.batch_number || "—")}</strong> <span class="scr-id-gap">Date:</span> <strong>${esc(script.print_date || "—")}</strong> <span class="scr-id-gap">Time:</span> <strong>${esc(script.print_time || "—")}</strong></div>

  </div>

  <div class="scr-main-grid">

    <div class="scr-table-wrap">

      <table class="scr-table">

        <thead>

          <tr><th rowspan="2" class="scr-la-head">LEARNING AREAS</th>${assessHeads}</tr>

          <tr class="scr-sub">${assessSub}</tr>

        </thead>

        <tbody>${bodyRows}

          <tr class="scr-avg"><td class="scr-la"><strong>Average Score</strong></td>${avgCells}</tr>

        </tbody>

      </table>

    </div>

    <div class="scr-rubric-box">

      <div class="scr-rubric-title">Rubrics Key</div>

      ${rubric}

      ${band8Html ? `<div class="scr-rubric-title scr-rubric-title--8">Grade 9 Eight-Level Bands</div><div class="scr-band8-wrap">${band8Html}</div>` : ""}

    </div>

  </div>

  <div class="scr-comments">

    <div class="scr-comment-block"><div class="scr-comment-label">Facilitator's Comments:</div><div class="scr-comment-lines"></div><div class="scr-comment-lines"></div>

      <div class="scr-sig-row"><span>Signature: ____________________</span><span>Date: ____________________</span></div></div>

    <div class="scr-comment-block"><div class="scr-comment-label">HOI Comments:</div><div class="scr-comment-lines"></div><div class="scr-comment-lines"></div>

      <div class="scr-sig-row"><span>Signature: ____________________</span><span>Date: ____________________</span></div></div>

    <div class="scr-comment-block"><div class="scr-comment-label">Parent/Guardian's Signature:</div><div class="scr-sig-row"><span>Signature: ____________________</span><span>Date: ____________________</span></div></div>

    <div class="scr-term-dates"><span>Term ends on: ____________________</span><span>Next term begins on: ____________________</span></div>

    <div class="scr-stamp">SCHOOL STAMP</div>

  </div>

  ${inst.motto ? `<div class="scr-motto">"${esc(inst.motto)}" · ${esc(inst.address || "")}</div>` : ""}

</div>`;

  }



  const PRINT_HEAD_CSS = `<style>@page { size: A4 portrait; margin: 0; }@media print { html, body { margin: 0 !important; padding: 0 !important; } }</style>`;

  function renderDocument(script, copyLabel, options) {

    const label = copyLabel || "LEARNER'S COPY";

    const embedCss = options?.embedCss;

    const cssTag = embedCss

      ? `<link rel="stylesheet" href="${CSS_HREF}?v=${REV}">`

      : `<link rel="stylesheet" href="${CSS_HREF}?v=${REV}">`;

    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>\u00A0</title>

${PRINT_HEAD_CSS}${cssTag}</head><body>

${renderSingleCopy(script, label)}

</body></html>`;

  }



  function renderDualDocument(script) {

    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>\u00A0</title>

${PRINT_HEAD_CSS}<link rel="stylesheet" href="${CSS_HREF}?v=${REV}"></head><body>

${renderSingleCopy(script, "INSTITUTION COPY")}

<div class="scr-page-break"></div>

${renderSingleCopy(script, "LEARNER'S COPY")}

</body></html>`;

  }



  function renderPreview(script) {

    const toolbar = `

      <div class="scr-preview-toolbar">

        <button type="button" class="ex-btn-sm" data-scr-print="institution"><i class="fa fa-print"></i> Print Institution Copy</button>

        <button type="button" class="ex-btn-sm" data-scr-download="institution"><i class="fa fa-file-pdf"></i> Download Institution Copy</button>

        <button type="button" class="ex-btn-sm" data-scr-print="learner"><i class="fa fa-print"></i> Print Learner Copy</button>

        <button type="button" class="ex-btn-sm" data-scr-download="learner"><i class="fa fa-file-pdf"></i> Download Learner Copy</button>

      </div>`;

    return `<div class="scr-preview-wrap">${toolbar}

      ${renderSingleCopy(script, "INSTITUTION COPY")}

      <div class="scr-page-break scr-page-break--preview"></div>

      ${renderSingleCopy(script, "LEARNER'S COPY")}

    </div>`;

  }



  function copyLabelFor(type) {

    return String(type || "").toLowerCase() === "institution" ? "INSTITUTION COPY" : "LEARNER'S COPY";

  }



  function buildPdfQuery(script, copyType) {

    const exam = script?.exam || {};

    const params = new URLSearchParams({

      copy: String(copyType || "learner").toLowerCase(),

      exam_type: exam.exam_type || "End Term",

      term: exam.term || script?.learner?.term || "Term 1",

      academic_year: exam.academic_year || script?.learner?.year || "2026/2027"

    });

    if (script?.batch_number) params.set("batch_number", script.batch_number);

    const instId = global.portalContext?.institution_id || global.IMIS_EXAM_WF?.state?.ctx?.institution_id;

    if (instId) params.set("institution_id", String(instId));

    return params;

  }



  function downloadPdf(script, filename, copyType, learnerId) {

    const learnerKey = learnerId || script?.learner_id || script?.learner?.id;

    if (!learnerKey) return Promise.resolve(false);

    const params = buildPdfQuery(script, copyType);

    const pdfName = String(filename || `assessment-report-${script?.learner?.name || "learner"}`)

      .replace(/\.html$/i, "")

      .replace(/[^\w.-]+/g, "_");

    const finalName = /\.pdf$/i.test(pdfName) ? pdfName : `${pdfName}.pdf`;

    const url = `/api/exam-engine/workflow/exam-script/${encodeURIComponent(learnerKey)}/pdf?${params.toString()}`;



    if (typeof global.downloadWithAuth === "function") {

      return global.downloadWithAuth(url, finalName)

        .then(() => true)

        .catch((err) => {

          throw new Error(err?.message || String(err) || "PDF download failed — check login and try again.");

        });

    }



    const token = resolveAuthToken();

    return fetch(url, {

      credentials: "same-origin",

      headers: {

        Accept: "application/pdf",

        ...(token ? { Authorization: `Bearer ${token}` } : {})

      }

    }).then(async (res) => {

      const contentType = String(res.headers.get("content-type") || "").toLowerCase();

      if (!res.ok) {

        const err = contentType.includes("json")

          ? await res.json().catch(() => ({}))

          : { error: await res.text().catch(() => "") };

        throw new Error(err.error || `PDF download failed (${res.status})`);

      }

      if (!contentType.includes("application/pdf")) {

        throw new Error("Server did not return a PDF file. Ensure PDF export is enabled on the server.");

      }

      const blob = await res.blob();

      downloadBlobFile(blob, finalName);

      return true;

    });

  }



  function openPrint(script, copyType) {

    const label = copyLabelFor(copyType);

    return printHtmlViaIframe(renderDocument(script, label), " ");

  }



  global.IMIS_EXAM_SCRIPT = {

    REV,

    CSS_HREF,

    renderDocument,

    renderDualDocument,

    renderSingleCopy,

    renderPreview,

    openPrint,

    downloadPdf,

    printHtmlViaIframe,

    copyLabelFor,

    formatIdField

  };

})(typeof window !== "undefined" ? window : globalThis);

