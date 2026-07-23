/**
 * IMIS comprehensive admission form & letter builders (rev159).
 */
(function (global) {
  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  function escAttr(v) {
    if (typeof escapeHtmlAttribute === "function") return escapeHtmlAttribute(v);
    return esc(v).replace(/"/g, "&quot;");
  }

  function isPublicInstitution(ctx = {}) {
    const cat = String(
      ctx.institution_category ||
        ctx.category ||
        global.portalContext?.institution_category ||
        global.portalContext?.category ||
        ""
    ).trim().toLowerCase();
    return /public/.test(cat);
  }

  function isSeniorSecondaryInstitution(ctx = {}) {
    const level = String(
      ctx.institution_level ||
        ctx.institution_level_code ||
        global.portalContext?.institution_level ||
        global.window?.dashboardSummaryInstitutionLevel ||
        ""
    ).trim().toUpperCase();
    if (level === "SS") return true;
    const code = String(ctx.institution_code || global.portalContext?.institution_code || "");
    const parts = code.split("/");
    if (String(parts[1] || "").toUpperCase() === "SS") return true;
    return /senior\s*secondary/i.test(String(ctx.institution_name || global.portalContext?.institution_name || ""));
  }

  function shouldShowAdmissionFeeStructure(ctx = {}) {
    return isSeniorSecondaryInstitution(ctx);
  }

  function resolveGradeOptions(ctx = {}) {
    if (Array.isArray(ctx.grade_options) && ctx.grade_options.length) return ctx.grade_options;
    if (typeof global.getInstitutionScopedGradeFormLists === "function") {
      const scoped = global.getInstitutionScopedGradeFormLists();
      return [...(scoped.gradeOptions || []), ...(scoped.formOptions || [])].filter(Boolean);
    }
    const ladder = global.INSTITUTION_GRADE_LADDER || global.meta?.gradeOptions || [];
    return Array.isArray(ladder) ? ladder : [];
  }

  function gradeApplies(gradeLabel = "", selected = "") {
    const g = String(gradeLabel || "").trim().toLowerCase();
    const s = String(selected || "").trim().toLowerCase();
    if (!s) return false;
    return g === s || g.replace(/\s+/g, "") === s.replace(/\s+/g, "");
  }

  function checkbox(checked, label) {
    return `<span class="adm-chk">${checked ? "☑" : "☐"} ${esc(label)}</span>`;
  }

  function fieldRow(label, value, colspan = 1) {
    return `<td class="adm-lbl">${esc(label)}</td><td class="adm-val" colspan="${colspan}">${esc(String(value ?? "") || "—")}</td>`;
  }

  function sectionHead(title) {
    return `<tr class="adm-section-head"><td colspan="4">${esc(title)}</td></tr>`;
  }

  async function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  async function embedRemoteImageAsDataUrl(url) {
    const src = String(url || "").trim();
    if (!src) return "";
    if (src.startsWith("data:")) return src;
    try {
      const res = await fetch(src, { credentials: "same-origin", mode: "cors" });
      if (res.ok) return blobToDataUrl(await res.blob());
    } catch (_) { /* try server path below */ }
    return src;
  }

  function buildAdmissionVerifyUrl(referenceNo) {
    const serial = String(referenceNo || "").trim();
    if (!serial) return "";
    return `${global.location?.origin || "https://www.theimis.com"}/verify/${encodeURIComponent(serial)}`;
  }

  function buildAdmissionQrPngUrl(referenceNo) {
    const serial = String(referenceNo || "").trim();
    if (!serial) return "";
    return `/api/admission/documents/qr.png?reference=${encodeURIComponent(serial)}`;
  }

  async function fetchAdmissionDocQrDataUrl(referenceNo) {
    const serial = String(referenceNo || "").trim();
    if (!serial) return "";
    const verifyUrl = buildAdmissionVerifyUrl(serial);
    const token = typeof global.getDashboardAuthToken === "function" ? global.getDashboardAuthToken() : "";
    const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};

    try {
      const res = await fetch("/api/admission/documents/qr-dataurl", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({ reference: serial, verifyUrl })
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.qrDataUrl?.startsWith("data:")) return data.qrDataUrl;
      }
    } catch (_) { /* try merit path */ }

    const mr = global.IMIS_MERIT_LIST_REPORT;
    if (mr?.fetchQrDataUrlFromServer) {
      const fromMr = await mr.fetchQrDataUrlFromServer(verifyUrl).catch(() => null);
      if (fromMr?.startsWith("data:")) return fromMr;
    }
    try {
      const res = await fetch("/api/exam-engine/workflow/merit-report/qr-dataurl", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({ verifyUrl })
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.qrDataUrl?.startsWith("data:")) return data.qrDataUrl;
      }
    } catch (_) { /* fall through */ }
    return "";
  }

  async function resolveScannableQrDataUrl(referenceNo) {
    const dataUrl = await fetchAdmissionDocQrDataUrl(referenceNo);
    if (String(dataUrl).startsWith("data:")) return dataUrl;
    return buildAdmissionQrPngUrl(referenceNo);
  }

  async function ensureQrEmbeddedDataUrl(referenceNo) {
    const dataUrl = await fetchAdmissionDocQrDataUrl(referenceNo);
    if (String(dataUrl).startsWith("data:")) return dataUrl;
    const pngUrl = buildAdmissionQrPngUrl(referenceNo);
    const token = typeof global.getDashboardAuthToken === "function" ? global.getDashboardAuthToken() : "";
    try {
      const res = await fetch(pngUrl, {
        credentials: "same-origin",
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (res.ok) return blobToDataUrl(await res.blob());
    } catch (_) { /* fall through */ }
    return "";
  }

  async function resolveAdmissionQrSources(referenceNo) {
    const embedded = await ensureQrEmbeddedDataUrl(referenceNo);
    const pngUrl = buildAdmissionQrPngUrl(referenceNo);
    return {
      qrDataUrl: embedded?.startsWith("data:") ? embedded : "",
      qrPngUrl: pngUrl,
      qrSrc: embedded?.startsWith("data:") ? embedded : pngUrl
    };
  }

  function buildDocQrFooterHtml(referenceNo, qrSrc) {
    const verifyUrl = buildAdmissionVerifyUrl(referenceNo);
    const src = String(qrSrc || "").trim();
    if (!src) return "";
    return `<div class="adm-qr-footer">
      <div class="adm-qr-footer__img"><img src="${escAttr(src)}" alt="Scannable verification QR code" width="96" height="96" /></div>
      <div class="adm-qr-footer__meta">
        <strong>Official Verification</strong>
        <span class="adm-qr-footer__ref">${esc(referenceNo)}</span>
        ${verifyUrl ? `<span class="adm-qr-footer__url">${esc(verifyUrl)}</span>` : ""}
        <span class="adm-qr-footer__hint">Scan QR to verify document authenticity</span>
      </div>
    </div>`;
  }

  function buildAdmissionSignatureStampHtml(institutionName, opts = {}) {
    const closingLead = opts.closingLead || "Yours faithfully,";
    return `<div class="adm-official-closing">
      <div class="adm-official-closing__sig">
        <p class="adm-official-closing__lead">${esc(closingLead)}</p>
        <div class="adm-signature-space" aria-label="Signature space"></div>
        <p class="adm-official-closing__name"><strong>Head of Institution / Principal</strong></p>
        <p class="adm-official-closing__school">${esc(institutionName || "Institution")}</p>
        <p class="adm-official-closing__caption">Signature &amp; date</p>
      </div>
      <div class="adm-official-closing__stamp">
        <div class="adm-stamp-box" aria-label="Official institution stamp space">
          <span>Official</span>
          <span>Institution</span>
          <span>Stamp</span>
        </div>
      </div>
    </div>`;
  }

  function admissionDocumentStyles() {
    const lh = global.IMIS_INSTITUTION_LETTERHEAD;
    const base = lh?.letterheadPrintStyles ? lh.letterheadPrintStyles() : "";
    return `${base}
      .adm-doc-body{padding:0;font-family:"Inter",system-ui,sans-serif;font-size:10px;color:#1e293b;line-height:1.5;}
      .adm-doc-intro{margin:0;padding:10px 18px;font-size:9px;color:#475569;background:#f8fafc;border-bottom:1px solid #cbd5e1;}
      .adm-doc-top-band{display:flex;justify-content:space-between;gap:12px;padding:10px 18px;background:linear-gradient(180deg,#0f2744 0%,#16365c 100%);color:#fff;border-bottom:3px solid #d4af37;}
      .adm-doc-top-band__left{flex:1;}
      .adm-doc-top-band__title{font-size:13px;font-weight:800;letter-spacing:0.4px;text-transform:uppercase;}
      .adm-doc-top-band__motto{font-size:8px;color:#fde68a;margin-top:3px;font-weight:600;letter-spacing:0.3px;}
      .adm-doc-top-band__box{border:2px solid #fde68a;border-radius:6px;padding:6px 10px;min-width:120px;text-align:center;background:rgba(255,255,255,0.06);}
      .adm-doc-top-band__box strong{display:block;font-size:7px;color:#fde68a;text-transform:uppercase;letter-spacing:0.4px;}
      .adm-doc-top-band__box span{font-size:10px;font-weight:700;color:#fff;}
      .adm-meta-row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:0 0 14px;}
      .adm-meta-box{border:2px solid #0f172a;border-radius:6px;padding:7px 10px;background:#fff;font-size:9px;box-shadow:0 1px 0 rgba(15,23,42,0.06);}
      .adm-meta-box strong{display:block;color:#0f172a;font-size:7px;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:3px;font-weight:800;}
      .adm-meta-box{color:#0f172a;font-weight:700;}
      .adm-form-table{width:100%;border-collapse:collapse;margin-top:4px;border:2px solid #0f172a;border-radius:6px;overflow:hidden;}
      .adm-form-table td,.adm-form-table th{border:1px solid #334155;padding:6px 8px;vertical-align:top;font-size:9px;}
      .adm-section-head td{background:linear-gradient(180deg,#fff8dc 0%,#fde68a 100%);color:#3d2f08;font-weight:800;text-transform:uppercase;letter-spacing:0.5px;font-size:8px;padding:6px 10px;border-color:#0f172a;}
      .adm-lbl{background:#0f172a;color:#f8fafc;font-weight:800;width:20%;white-space:nowrap;font-size:8.5px;text-transform:uppercase;letter-spacing:0.25px;}
      .adm-val{background:#fff;color:#0f172a;font-weight:700;border-left:2px solid #cbd5e1;}
      .adm-chk{display:inline-block;margin-right:8px;margin-bottom:2px;white-space:nowrap;font-size:8.5px;}
      .adm-chk-row{padding:3px 0;}
      .adm-photo-box{width:72px;height:88px;border:1px dashed #94a3b8;border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:7px;color:#94a3b8;text-align:center;padding:4px;background:#fff;}
      .adm-parent-table{width:100%;border-collapse:collapse;margin-top:2px;}
      .adm-parent-table th{background:#f1f5f9;color:#334155;font-size:8px;padding:4px 6px;border:1px solid #e2e8f0;}
      .adm-parent-table td{border:1px solid #e2e8f0;padding:5px 6px;font-size:8.5px;line-height:1.4;}
      .adm-declaration{margin-top:10px;padding:8px 10px;border:1px solid #fde68a;border-radius:4px;background:#fffbeb;font-size:8.5px;line-height:1.5;}
      .adm-signatures{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:16px;}
      .adm-signatures div{border-top:1px solid #cbd5e1;padding-top:5px;font-size:7.5px;color:#64748b;min-height:36px;}
      .adm-official-use{margin-top:12px;border:1px solid #e2e8f0;border-radius:4px;padding:8px;background:#f8fafc;}
      .adm-official-use h6{margin:0 0 5px;font-size:8px;text-transform:uppercase;color:#475569;letter-spacing:0.4px;}
      .adm-letter-body{padding:0;font-family:"Inter",system-ui,sans-serif;font-size:10.5px;line-height:1.65;color:#1e293b;background:#fff;}
      .adm-letter-inner{padding:16px 22px 20px;border-left:4px solid #d4af37;}
      .adm-letter-ref{font-size:9px;color:#334155;margin-bottom:10px;padding-bottom:8px;border-bottom:2px solid #cbd5e1;font-weight:700;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;}
      .adm-letter-subject{text-align:center;font-weight:800;margin:14px 0 12px;font-size:11px;text-transform:uppercase;color:#0f2744;letter-spacing:0.35px;background:linear-gradient(180deg,#eef2ff 0%,#dbeafe 100%);border:2px solid #0f2744;border-radius:6px;padding:10px 12px;}
      .adm-letter-details{width:100%;border-collapse:collapse;margin:12px 0;border:2px solid #0f172a;border-radius:6px;overflow:hidden;}
      .adm-letter-details th,.adm-letter-details td{border:1px solid #334155;padding:7px 10px;font-size:9.5px;}
      .adm-letter-details th{background:#0f172a;color:#f8fafc;width:18%;font-weight:800;text-transform:uppercase;letter-spacing:0.25px;font-size:8px;}
      .adm-letter-details td{background:#fff;color:#0f172a;font-weight:700;}
      .adm-fees-table{width:100%;border-collapse:collapse;margin:8px 0;}
      .adm-fees-table th,.adm-fees-table td{border:1px solid #e2e8f0;padding:4px 8px;font-size:9px;}
      .adm-fees-table th{background:#f1f5f9;color:#334155;}
      .adm-fees-total{font-weight:700;background:#fffbeb;}
      .adm-letter-rules{margin:8px 0;padding-left:16px;font-size:9px;}
      .adm-letter-rules li{margin-bottom:3px;}
      .adm-letter-docs{margin:8px 0;padding:8px 10px;border:1px solid #e2e8f0;border-radius:4px;background:#f8fafc;font-size:9px;}
      .adm-letter-docs ul{margin:4px 0 0;padding-left:16px;}
      .adm-letter-closing{margin-top:14px;}
      .adm-official-closing{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-top:16px;padding-top:8px;page-break-inside:avoid;}
      .adm-official-closing__sig{flex:1;min-width:180px;}
      .adm-official-closing__lead{margin:0 0 8px;font-size:10px;color:#334155;}
      .adm-signature-space{height:42px;border-bottom:1px solid #334155;margin:0 0 8px;max-width:240px;}
      .adm-official-closing__name{margin:0;font-size:10px;color:#0f172a;}
      .adm-official-closing__school{margin:2px 0 0;font-size:9.5px;color:#475569;font-weight:600;}
      .adm-official-closing__caption{margin:4px 0 0;font-size:7.5px;color:#94a3b8;text-transform:uppercase;letter-spacing:0.3px;}
      .adm-official-closing__stamp{flex:0 0 100px;text-align:center;}
      .adm-stamp-box{width:88px;height:88px;border:2px dashed #94a3b8;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:7px;color:#64748b;line-height:1.2;text-transform:uppercase;letter-spacing:0.2px;background:rgba(248,250,252,0.8);margin:0 auto;}
      .adm-stamp-box span{display:block;}
      .adm-signatures{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:14px;}
      .adm-signatures div{border-top:1px solid #cbd5e1;padding-top:28px;font-size:7.5px;color:#64748b;min-height:48px;position:relative;}
      .adm-signatures div::before{content:"";position:absolute;top:6px;left:0;right:0;height:20px;border-bottom:1px dashed #cbd5e1;}
      .adm-footer-bar{margin-top:14px;background:#0d1b2e;color:#fde68a;text-align:center;padding:6px 8px;font-size:7px;letter-spacing:0.4px;border-radius:0 0 4px 4px;}
      .adm-qr-footer{display:flex;align-items:center;gap:12px;margin-top:14px;padding:10px 12px;border:2px solid #0f172a;border-radius:6px;background:#f8fafc;page-break-inside:avoid;}
      .adm-qr-footer__img{flex:0 0 96px;width:96px;height:96px;border:2px solid #0f172a;border-radius:4px;background:#fff;padding:4px;display:flex;align-items:center;justify-content:center;}
      .adm-qr-footer__img img{width:100%;height:100%;object-fit:contain;display:block;}
      .adm-qr-footer__meta{display:flex;flex-direction:column;gap:2px;font-size:8px;color:#475569;min-width:0;}
      .adm-qr-footer__meta strong{font-size:8px;color:#0f172a;text-transform:uppercase;letter-spacing:0.3px;}
      .adm-qr-footer__ref{font-family:monospace;font-size:7px;color:#0369a1;word-break:break-all;}
      .adm-qr-footer__url{font-size:6.5px;color:#64748b;word-break:break-all;}
      .adm-qr-footer__hint{font-size:7px;color:#92400e;font-style:italic;}
      .adm-manual-form{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:3px 5px;padding:8px 10px;background:linear-gradient(180deg,#fff8dc 0%,#fde68a 100%);border:1px solid rgba(212,175,55,0.45);border-radius:8px;margin-bottom:10px;}
      .adm-manual-form .reg-field{min-width:0;max-width:none;margin:0;}
      .adm-manual-form label{font-size:0.62rem;color:#5c4a0f;font-weight:600;line-height:0.95;margin:0 0 1px;display:block;}
      .adm-manual-form input,.adm-manual-form select{font-size:0.68rem;padding:2px 4px;width:100%;line-height:0.95;min-height:22px;}
      .adm-manual-form__actions{grid-column:1/-1;display:flex;align-items:center;gap:6px;padding-top:4px;}
      @media print{.adm-manual-form{display:none!important;}.adm-qr-footer,.adm-qr-footer__img img{-webkit-print-color-adjust:exact;print-color-adjust:exact;}}
    `;
  }

  function normalizePayload(payload = {}) {
    const learner = payload.learner_details || payload.learner || {};
    const parent = payload.parent_guardian_details || payload.parent || {};
    const extra = payload.form_extra || payload.extra || {};
    const portal = global.portalContext || {};
    return {
      learner,
      parent,
      extra,
      reference_no: payload.reference_no || "",
      generated_at: payload.generated_at || new Date().toISOString(),
      letterhead_file_path: payload.letterhead_file_path || portal.letterhead_file_path,
      institution_motto: payload.institution_motto || portal.institution_motto || "",
      institution_phones: payload.institution_phones || portal.institution_phones || [],
      institution_emails: payload.institution_emails || portal.institution_emails || [],
      postal_address: payload.postal_address || portal.postal_address || "",
      town: payload.town || portal.town || "",
      phone: payload.phone || portal.phone || "",
      email: payload.email || portal.email || "",
      po_box: payload.po_box || portal.po_box || "",
      learner_declaration: payload.learner_declaration || "",
      parent_declaration: payload.parent_declaration || "",
      institution_name: learner.institution_name || portal.institution_name || "Institution",
      institution_code: learner.institution_code || portal.institution_code || "",
      institution_category: payload.institution_category || portal.institution_category || "",
      grade_options: payload.grade_options || resolveGradeOptions(payload),
      reporting_date: payload.reporting_date || extra.reporting_date || "",
      admission_number: learner.admission_number || extra.admission_number || "",
      grade_applied: learner.grade || learner.form_name || extra.grade_applied || extra.grade || "",
      category: extra.category || learner.boarder_category || "Day Scholar"
    };
  }

  function resolveAdmissionMotto(norm = {}) {
    const lh = global.IMIS_INSTITUTION_LETTERHEAD;
    if (lh?.resolveInstitutionMotto) {
      return String(lh.resolveInstitutionMotto(norm) || "").trim();
    }
    return String(norm.institution_motto || global.portalContext?.institution_motto || "").trim();
  }

  function resolveAdmissionFooterBar(norm = {}) {
    const motto = resolveAdmissionMotto(norm);
    if (motto) return motto.toUpperCase();
    return "";
  }

  function buildLetterheadOptions(norm = {}, documentTitle = "", ref = "", qr = {}) {
    return {
      institution_name: norm.institution_name,
      institution_code: norm.institution_code,
      letterhead_file_path: norm.letterhead_file_path,
      institution_motto: norm.institution_motto,
      institution_phones: norm.institution_phones,
      institution_emails: norm.institution_emails,
      postal_address: norm.postal_address,
      town: norm.town,
      phone: norm.phone,
      email: norm.email,
      po_box: norm.po_box,
      documentTitle,
      includeExamInfo: false,
      qrDataUrl: qr.qrDataUrl,
      qrPngUrl: qr.qrPngUrl,
      serialNo: ref
    };
  }

  async function buildComprehensiveAdmissionFormHtml(payload = {}, options = {}) {
    const norm = normalizePayload(payload);
    const { learner, parent, extra, grade_options: gradeOptions } = norm;
    const lh = global.IMIS_INSTITUTION_LETTERHEAD;
    const ref = norm.reference_no || `ADM-FORM-${Date.now()}`;
    const qr = await resolveAdmissionQrSources(ref);
    const letterheadHtml = lh?.buildLetterheadHtml
      ? lh.buildLetterheadHtml(buildLetterheadOptions(norm, "INSTITUTION ADMISSION FORM", ref, qr))
      : `<h2>${esc(norm.institution_name)}</h2>`;

    const selectedGrade = norm.grade_applied;
    const gradeChecks = (gradeOptions.length ? gradeOptions : ["PP1", "PP2", "Grade 1"])
      .map((g) => checkbox(gradeApplies(g, selectedGrade), g))
      .join("");

    const gender = String(learner.gender || extra.gender || "").trim();
    const category = String(norm.category || "").trim();
    const catOpts = ["Boarder", "Day Scholar", "Partial Boarder", "Special Needs"];

    const parentTable = `<table class="adm-parent-table">
      <thead><tr><th>Father / Guardian</th><th>Mother / Guardian</th></tr></thead>
      <tbody>
        <tr><td><strong>Name:</strong> ${esc(parent.parent_full_name || learner.parent_full_name || extra.father_name || "—")}<br>
          <strong>Occupation:</strong> ${esc(parent.parent_occupation || learner.parent_occupation || extra.father_occupation || "—")}<br>
          <strong>ID/Passport:</strong> ${esc(parent.parent_id_number || learner.parent_id_number || "—")}<br>
          <strong>Phone:</strong> ${esc(parent.parent_phone || learner.parent_phone || extra.father_phone || "—")}<br>
          <strong>Email:</strong> ${esc(parent.parent_email || learner.parent_email || "—")}<br>
          <strong>Address:</strong> ${esc(parent.parent_residence || learner.parent_residence || extra.father_address || "—")}<br>
          <strong>Relationship:</strong> ${esc(parent.parent_relationship || learner.parent_relationship || "—")}</td>
        <td><strong>Name:</strong> ${esc(parent.parent2_full_name || learner.parent2_full_name || extra.mother_name || "—")}<br>
          <strong>Occupation:</strong> ${esc(parent.parent2_occupation || learner.parent2_occupation || extra.mother_occupation || "—")}<br>
          <strong>ID/Passport:</strong> ${esc(parent.parent2_id_number || learner.parent2_id_number || "—")}<br>
          <strong>Phone:</strong> ${esc(parent.parent2_phone_primary || learner.parent2_phone_primary || extra.mother_phone || "—")}<br>
          <strong>Email:</strong> ${esc(parent.parent2_email || learner.parent2_email || "—")}<br>
          <strong>Address:</strong> ${esc(parent.parent2_residence || learner.parent2_residence || extra.mother_address || "—")}<br>
          <strong>Relationship:</strong> ${esc(parent.parent2_relationship || learner.parent2_relationship || "—")}</td></tr>
      </tbody></table>`;

    const docs = extra.documents_submitted || {};
    const docItems = [
      ["Birth Certificate", docs.birth_certificate],
      ["Transfer Cert.", docs.transfer_cert],
      ["School Report", docs.school_report],
      ["Passport Photos (2)", docs.passport_photos],
      ["Immunization Card", docs.immunization],
      ["Parent ID Copy", docs.parent_id],
      ["UPI/Index No.", docs.upi_index],
      ["Other", docs.other]
    ];

    const admissionMotto = resolveAdmissionMotto(norm);
    const admissionFooter = resolveAdmissionFooterBar(norm);

    const body = `<div class="adm-doc-body">
      <div class="adm-doc-top-band">
        <div class="adm-doc-top-band__left">
          <div class="adm-doc-top-band__title">Institution Admission Form</div>
          ${admissionMotto ? `<div class="adm-doc-top-band__motto">${esc(admissionMotto)}</div>` : ""}
        </div>
        <div class="adm-doc-top-band__box"><strong>Admission No.</strong><span>${esc(norm.admission_number || "Pending")}</span></div>
      </div>
      <p class="adm-doc-intro">Complete all sections accurately. Attach supporting documents listed in Section F. False information may lead to cancellation of admission.</p>
      <div class="adm-meta-row">
        <div class="adm-meta-box"><strong>Admission No.</strong>${esc(norm.admission_number || "Pending")}</div>
        <div class="adm-meta-box"><strong>Reference</strong>${esc(ref)}</div>
        <div class="adm-meta-box"><strong>Academic Year</strong>${esc(extra.academic_year || global.meta?.currentAcademicYear || "—")}</div>
        <div class="adm-meta-box"><strong>Reporting Date</strong>${esc(String(extra.reporting_date || norm.reporting_date || "—").slice(0, 10))}</div>
      </div>
      <table class="adm-form-table">
        ${sectionHead("A. Learner Personal Details")}
        <tr><td class="adm-lbl">Full Name</td><td class="adm-val" colspan="3">${esc(learner.full_name || extra.full_name)}</td></tr>
        <tr>${fieldRow("Date of Birth", learner.date_of_birth || extra.date_of_birth)}${fieldRow("Age (Yrs/Mo)", extra.age || "—")}</tr>
        <tr><td class="adm-lbl">Gender</td><td class="adm-val">${checkbox(/^m/i.test(gender), "Male")} ${checkbox(/^f/i.test(gender), "Female")}</td>
          <td class="adm-lbl">Blood Group</td><td class="adm-val">${esc(extra.blood_group || learner.blood_group || "—")}</td></tr>
        <tr><td class="adm-lbl">Grade Applying For</td><td class="adm-val adm-chk-row" colspan="3">${gradeChecks}</td></tr>
        <tr>${fieldRow("Stream", learner.stream || extra.stream || "—")}${fieldRow("Category", category || "Day Scholar")}</tr>
        <tr><td class="adm-lbl">Learner Category</td><td class="adm-val adm-chk-row" colspan="3">${catOpts.map((c) => checkbox(new RegExp(c.split(" ")[0], "i").test(category), c)).join("")}</td></tr>
        <tr>${fieldRow("Previous School", extra.previous_school || learner.previous_school)}${fieldRow("Transfer Cert No.", extra.transfer_cert_no || "—")}</tr>
        <tr>${fieldRow("UPI/Index No.", learner.upi_number || extra.upi_number)}${fieldRow("Nationality", extra.nationality || "Kenyan")}</tr>
        <tr>${fieldRow("Allergies", extra.allergies || learner.medical_condition_notes || "None")}${fieldRow("Health Conditions", extra.health_conditions || (learner.has_medical_condition === "Yes" ? learner.medical_condition_notes : "None"))}</tr>
        <tr>${fieldRow("Genotype", extra.genotype || "—")}${fieldRow("Religion", extra.religion || "—")}</tr>
        ${sectionHead("B. Residence Details")}
        <tr>${fieldRow("Estate/Village", learner.village || extra.estate || "—")}${fieldRow("Location/Street", learner.location || extra.location_street || "—")}</tr>
        <tr>${fieldRow("County", learner.county || extra.county || "—")}${fieldRow("Sub-County", learner.sub_county || extra.sub_county || "—")}</tr>
        <tr>${fieldRow("Ward", extra.ward || learner.sub_location || "—")}${fieldRow("Distance from School (KM)", extra.distance_km || "—")}</tr>
        ${sectionHead("C. Parents / Guardians Details")}
        <tr><td colspan="4">${parentTable}</td></tr>
        ${sectionHead("D. Next of Kin / Emergency Contact")}
        <tr>${fieldRow("Contact 1 — Name", extra.nok1_name || "—")}${fieldRow("Relationship", extra.nok1_relationship || "—")}</tr>
        <tr>${fieldRow("Phone", extra.nok1_phone || "—")}${fieldRow("Address", extra.nok1_address || "—")}</tr>
        <tr>${fieldRow("Contact 2 — Name", extra.nok2_name || "—")}${fieldRow("Relationship", extra.nok2_relationship || "—")}</tr>
        <tr>${fieldRow("Phone", extra.nok2_phone || "—")}${fieldRow("Address", extra.nok2_address || "—")}</tr>
        ${sectionHead("E. Medical Information")}
        <tr>${fieldRow("Doctor/Clinic", extra.doctor_clinic || "—")}${fieldRow("Doctor Phone", extra.doctor_phone || "—")}</tr>
        <tr><td class="adm-lbl">Ongoing Medication</td><td class="adm-val">${checkbox(extra.ongoing_medication === "Yes", "Yes")} ${checkbox(extra.ongoing_medication !== "Yes", "No")} ${extra.medication_specify ? ` — ${esc(extra.medication_specify)}` : ""}</td>
          <td class="adm-lbl">Medical Insurance</td><td class="adm-val">${checkbox(extra.medical_insurance === "Yes", "Yes")} ${checkbox(extra.medical_insurance !== "Yes", "No")} ${extra.insurance_name ? ` — ${esc(extra.insurance_name)}` : ""}</td></tr>
        <tr>${fieldRow("Emergency Notes", extra.emergency_notes || "—", 3)}</tr>
        ${sectionHead("F. Documents Submitted")}
        <tr><td class="adm-val adm-chk-row" colspan="4">${docItems.map(([label, on]) => checkbox(Boolean(on), label)).join("")}${extra.documents_other ? ` <em>Other: ${esc(extra.documents_other)}</em>` : ""}</td></tr>
        ${sectionHead("G. Declaration")}
      </table>
      <div class="adm-declaration">
        <strong>Learner declaration:</strong> ${esc(norm.learner_declaration || "I confirm the information provided is true and complete.")}<br><br>
        <strong>Parent/Guardian declaration:</strong> ${esc(norm.parent_declaration || "I/we confirm the learner details are accurate and authorize this admission request.")}
      </div>
      <div class="adm-signatures">
        <div>Parent/Guardian name, signature &amp; date</div>
        <div>Learner signature &amp; date</div>
        <div>Official use — received by</div>
      </div>
      ${buildAdmissionSignatureStampHtml(norm.institution_name, { closingLead: "Authorized by:" })}
      <div class="adm-official-use">
        <h6>For Official Use Only</h6>
        <table class="adm-form-table">
          <tr>${fieldRow("Application Received By", extra.received_by || "—")}${fieldRow("Date Received", extra.date_received || "—")}</tr>
          <tr>${fieldRow("Documents Verified", extra.documents_verified || "—")}${fieldRow("Admission Approved", extra.admission_approved || "—")}</tr>
          <tr>${fieldRow("Admitted To Class", extra.admitted_class || selectedGrade || "—")}${fieldRow("Approved By", extra.approved_by || "—")}</tr>
        </table>
      </div>
      ${buildDocQrFooterHtml(ref, qr.qrSrc)}
      ${admissionFooter ? `<div class="adm-footer-bar">${esc(admissionFooter)}</div>` : ""}
    </div>`;

    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Admission Form — ${esc(learner.full_name || "Learner")}</title><style>${admissionDocumentStyles()}</style></head><body><div class="iml-page"><div class="page">${letterheadHtml}${body}</div></div></body></html>`;
  }

  async function buildComprehensiveAdmissionLetterHtml(payload = {}, options = {}) {
    const norm = normalizePayload(payload);
    const { learner, extra } = norm;
    const lh = global.IMIS_INSTITUTION_LETTERHEAD;
    const ref = norm.reference_no || `ADM-LTR-${norm.admission_number || Date.now()}`;
    const qr = options.qrDataUrl
      ? { qrDataUrl: options.qrDataUrl, qrPngUrl: "", qrSrc: options.qrDataUrl }
      : await resolveAdmissionQrSources(ref);
    const letterheadHtml = lh?.buildLetterheadHtml
      ? lh.buildLetterheadHtml(buildLetterheadOptions(norm, "ADMISSION LETTER", ref, qr))
      : "";

    const learnerName = learner.full_name || extra.full_name || "Learner";
    const grade = norm.grade_applied || "—";
    const stream = learner.stream || extra.stream || "—";
    const reportingDate = norm.reporting_date || extra.reporting_date || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const showFees = shouldShowAdmissionFeeStructure(norm) && options.includeFees !== false;

    const feeRows = showFees
      ? `<table class="adm-fees-table">
          <thead><tr><th>Item</th><th>Amount (KES per term)</th></tr></thead>
          <tbody>
            <tr><td>Tuition Fees</td><td>${esc(extra.fee_tuition || "5,000")}</td></tr>
            <tr><td>Development Levy</td><td>${esc(extra.fee_development || "2,500")}</td></tr>
            <tr><td>Activity Fee</td><td>${esc(extra.fee_activity || "1,200")}</td></tr>
            <tr><td>Examination Fee</td><td>${esc(extra.fee_exam || "900")}</td></tr>
            <tr><td>ICT / Library</td><td>${esc(extra.fee_ict || "800")}</td></tr>
            <tr class="adm-fees-total"><td>Total per term</td><td>${esc(extra.fee_total || "12,400")}</td></tr>
          </tbody></table>`
      : "";

    const rules = [
      "Learners must report on the date indicated with all required documents.",
      "School uniform and learning materials must conform to institution policy.",
      "Parents/guardians must maintain active contact with class teachers.",
      "Punctuality, discipline, and CBC competency development are mandatory.",
      "Medical conditions must be declared to the school nurse on reporting.",
      "Use of mobile phones during class hours is prohibited unless authorized.",
      "All fees (where applicable) must be settled per the institution finance policy.",
      "Learners must participate in co-curricular activities as scheduled.",
      "Bullying, misconduct, and exam malpractice attract strict sanctions.",
      "The institution reserves the right to verify all submitted documents."
    ];

    const body = `<div class="adm-letter-body">
      <div class="adm-letter-inner">
      <div class="adm-letter-ref"><span>Ref: ${esc(ref)}</span><span>Date: ${esc(String(reportingDate).slice(0, 10))}</span></div>
      <p><strong>${esc(learnerName)}</strong><br>${esc(extra.learner_address || learner.village || learner.postal_address || learner.county || "—")}</p>
      <p class="adm-letter-subject">Re: Offer of Admission — ${esc(String(grade).toUpperCase())}${stream && stream !== "—" ? ` (${esc(stream)})` : ""}</p>
      <p>Dear Parent/Guardian and ${esc(learnerName)},</p>
      <p>We are pleased to offer <strong>${esc(learnerName)}</strong> a place at <strong>${esc(norm.institution_name)}</strong> for ${esc(grade)}${stream && stream !== "—" ? `, stream ${esc(stream)}` : ""}. This letter confirms provisional admission subject to verification of documents and compliance with institution policies.</p>
      <table class="adm-letter-details">
        <tr><th>Learner Name</th><td>${esc(learnerName)}</td><th>Date of Birth</th><td>${esc(learner.date_of_birth || extra.date_of_birth || "—")}</td></tr>
        <tr><th>Grade Admitted</th><td>${esc(grade)}</td><th>Stream</th><td>${esc(stream)}</td></tr>
        <tr><th>Admission Number</th><td>${esc(norm.admission_number || "Pending")}</td><th>Category</th><td>${esc(norm.category)}</td></tr>
        <tr><th>Reporting Date</th><td>${esc(String(reportingDate).slice(0, 10))}</td><th>Academic Year</th><td>${esc(extra.academic_year || global.meta?.currentAcademicYear || "—")}</td></tr>
        <tr><th>UPI/Index No.</th><td>${esc(learner.upi_number || extra.upi_number || "—")}</td><th>Reference</th><td>${esc(ref)}</td></tr>
      </table>
      ${feeRows ? `<h4 style="margin:10px 0 5px;font-size:10px;color:#334155;font-weight:700;">School Fees Structure (Per Term — Senior Secondary)</h4>${feeRows}` : ""}
      <h4 style="margin:10px 0 5px;font-size:10px;color:#334155;font-weight:700;">Conditions of Admission</h4>
      <ol class="adm-letter-rules">${rules.map((r) => `<li>${esc(r)}</li>`).join("")}</ol>
      <div class="adm-letter-docs">
        <strong>Required documents on reporting day:</strong>
        <ul>
          <li>Original birth certificate and one photocopy</li>
          <li>Immunization / health card</li>
          <li>Two recent passport-size photographs</li>
          <li>Parent/guardian national ID copy</li>
          <li>Previous school leaving certificate and report (if applicable)</li>
          <li>UPI/index number evidence (if available)</li>
        </ul>
      </div>
      <p>Our institution is committed to CBC holistic development — competencies, values, and character. To accept this offer, report on the date indicated above with all required documents.</p>
      ${buildAdmissionSignatureStampHtml(norm.institution_name)}
      ${buildDocQrFooterHtml(ref, qr.qrSrc)}
      <div class="adm-footer-bar">ASPIRE FOR EXCELLENCE · VALUES · COMPETENCIES · CHARACTER</div>
      </div>
    </div>`;

    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Admission Letter — ${esc(learnerName)}</title><style>${admissionDocumentStyles()}</style></head><body><div class="iml-page"><div class="page">${letterheadHtml}${body}</div></div></body></html>`;
  }

  function collectManualAdmissionFormPayload() {
    const val = (id) => String(document.getElementById(id)?.value || "").trim();
    const gradeApplied = val("admManualGrade") || val("admissionDocGrade");
    return {
      reference_no: `ADM-MANUAL-${Date.now()}`,
      generated_at: new Date().toISOString(),
      letterhead_file_path: document.getElementById("admissionLetterheadPath")?.value || null,
      institution_category: global.portalContext?.institution_category || "",
      grade_options: resolveGradeOptions(),
      reporting_date: val("admManualReportingDate"),
      learner_details: {
        full_name: val("admManualFullName"),
        date_of_birth: val("admManualDob"),
        gender: val("admManualGender"),
        grade: gradeApplied,
        stream: val("admManualStream"),
        upi_number: val("admManualUpi"),
        county: val("admManualCounty"),
        sub_county: val("admManualSubCounty"),
        village: val("admManualEstate"),
        location: val("admManualLocation"),
        institution_name: global.portalContext?.institution_name,
        institution_code: global.portalContext?.institution_code
      },
      parent_guardian_details: {
        parent_full_name: val("admManualParent1Name"),
        parent_phone: val("admManualParent1Phone"),
        parent_id_number: val("admManualParent1Id"),
        parent_email: val("admManualParent1Email"),
        parent_residence: val("admManualParent1Address"),
        parent_relationship: val("admManualParent1Relation"),
        parent_occupation: val("admManualParent1Occupation"),
        parent2_full_name: val("admManualParent2Name"),
        parent2_phone_primary: val("admManualParent2Phone"),
        parent2_email: val("admManualParent2Email"),
        parent2_residence: val("admManualParent2Address"),
        parent2_relationship: val("admManualParent2Relation"),
        parent2_occupation: val("admManualParent2Occupation")
      },
      form_extra: {
        full_name: val("admManualFullName"),
        grade_applied: gradeApplied,
        stream: val("admManualStream"),
        category: val("admManualCategory"),
        previous_school: val("admManualPrevSchool"),
        allergies: val("admManualAllergies"),
        health_conditions: val("admManualHealth"),
        estate: val("admManualEstate"),
        location_street: val("admManualLocation"),
        county: val("admManualCounty"),
        sub_county: val("admManualSubCounty"),
        ward: val("admManualWard"),
        distance_km: val("admManualDistance"),
        nok1_name: val("admManualNok1Name"),
        nok1_phone: val("admManualNok1Phone"),
        nok1_relationship: val("admManualNok1Relation"),
        reporting_date: val("admManualReportingDate")
      },
      learner_declaration: "I confirm the information provided is true and complete.",
      parent_declaration: "I/we confirm the learner details are accurate and authorize this admission request."
    };
  }

  function buildManualAdmissionFormFieldsHtml(gradeOptions = []) {
    const grades = gradeOptions.length ? gradeOptions : resolveGradeOptions();
    const gradeOpts = grades.map((g) => `<option value="${escAttr(g)}">${esc(g)}</option>`).join("");
    return `<div class="adm-manual-form" id="admManualFormPanel">
      <div class="reg-field"><label for="admManualFullName">Full name</label><input id="admManualFullName" type="text" placeholder="Learner name" /></div>
      <div class="reg-field"><label for="admManualDob">DOB</label><input id="admManualDob" type="date" /></div>
      <div class="reg-field"><label for="admManualGender">Gender</label><select id="admManualGender"><option value="">—</option><option value="Male">M</option><option value="Female">F</option></select></div>
      <div class="reg-field"><label for="admManualGrade">Grade</label><select id="admManualGrade"><option value="">Grade</option>${gradeOpts}</select></div>
      <div class="reg-field"><label for="admManualStream">Stream</label><input id="admManualStream" type="text" placeholder="Stream" /></div>
      <div class="reg-field"><label for="admManualCategory">Category</label><select id="admManualCategory"><option value="Day Scholar">Day</option><option value="Boarder">Boarder</option><option value="Partial Boarder">Partial</option><option value="Special Needs">SNE</option></select></div>
      <div class="reg-field"><label for="admManualUpi">UPI/Index</label><input id="admManualUpi" type="text" /></div>
      <div class="reg-field"><label for="admManualPrevSchool">Prev. school</label><input id="admManualPrevSchool" type="text" /></div>
      <div class="reg-field"><label for="admManualEstate">Estate/Village</label><input id="admManualEstate" type="text" /></div>
      <div class="reg-field"><label for="admManualLocation">Location</label><input id="admManualLocation" type="text" /></div>
      <div class="reg-field"><label for="admManualCounty">County</label><input id="admManualCounty" type="text" /></div>
      <div class="reg-field"><label for="admManualSubCounty">Sub-County</label><input id="admManualSubCounty" type="text" /></div>
      <div class="reg-field"><label for="admManualWard">Ward</label><input id="admManualWard" type="text" /></div>
      <div class="reg-field"><label for="admManualDistance">Dist (KM)</label><input id="admManualDistance" type="text" /></div>
      <div class="reg-field"><label for="admManualParent1Name">Parent 1 name</label><input id="admManualParent1Name" type="text" /></div>
      <div class="reg-field"><label for="admManualParent1Phone">Parent 1 mobile</label><input id="admManualParent1Phone" type="tel" /></div>
      <div class="reg-field"><label for="admManualParent1Id">Parent 1 ID</label><input id="admManualParent1Id" type="text" /></div>
      <div class="reg-field"><label for="admManualParent1Relation">Relation</label><input id="admManualParent1Relation" type="text" placeholder="Father/Mother" /></div>
      <div class="reg-field"><label for="admManualParent1Occupation">Occupation</label><input id="admManualParent1Occupation" type="text" /></div>
      <div class="reg-field"><label for="admManualParent1Email">Email</label><input id="admManualParent1Email" type="email" /></div>
      <div class="reg-field"><label for="admManualParent1Address">Address</label><input id="admManualParent1Address" type="text" /></div>
      <div class="reg-field"><label for="admManualParent2Name">Parent 2 name</label><input id="admManualParent2Name" type="text" /></div>
      <div class="reg-field"><label for="admManualParent2Phone">Parent 2 mobile</label><input id="admManualParent2Phone" type="tel" /></div>
      <div class="reg-field"><label for="admManualParent2Relation">Relation</label><input id="admManualParent2Relation" type="text" /></div>
      <div class="reg-field"><label for="admManualParent2Occupation">Occupation</label><input id="admManualParent2Occupation" type="text" /></div>
      <div class="reg-field"><label for="admManualParent2Email">Email</label><input id="admManualParent2Email" type="email" /></div>
      <div class="reg-field"><label for="admManualParent2Address">Address</label><input id="admManualParent2Address" type="text" /></div>
      <div class="reg-field"><label for="admManualNok1Name">Emergency name</label><input id="admManualNok1Name" type="text" /></div>
      <div class="reg-field"><label for="admManualNok1Phone">Emergency phone</label><input id="admManualNok1Phone" type="tel" /></div>
      <div class="reg-field"><label for="admManualNok1Relation">Emergency rel.</label><input id="admManualNok1Relation" type="text" /></div>
      <div class="reg-field"><label for="admManualAllergies">Allergies</label><input id="admManualAllergies" type="text" placeholder="None" /></div>
      <div class="reg-field"><label for="admManualHealth">Health</label><input id="admManualHealth" type="text" placeholder="None" /></div>
      <div class="reg-field"><label for="admManualReportingDate">Reporting</label><input id="admManualReportingDate" type="date" /></div>
      <div class="adm-manual-form__actions">
        <button type="button" id="admManualProcessFormBtn" class="adm-grid-btn ax-btn ax-btn--process admission-gold-btn">Process Form</button>
        <button type="button" id="admManualProcessLetterBtn" class="adm-grid-btn ax-btn ax-btn--process admission-gold-btn">Process Letter</button>
      </div>
    </div>`;
  }

  global.IMIS_ADMISSION_DOCUMENTS = {
    buildComprehensiveAdmissionFormHtml,
    buildComprehensiveAdmissionLetterHtml,
    fetchAdmissionDocQrDataUrl,
    resolveScannableQrDataUrl,
    resolveAdmissionQrSources,
    buildAdmissionSignatureStampHtml,
    collectManualAdmissionFormPayload,
    buildManualAdmissionFormFieldsHtml,
    isPublicInstitution,
    isSeniorSecondaryInstitution,
    shouldShowAdmissionFeeStructure,
    resolveGradeOptions
  };
})(typeof window !== "undefined" ? window : globalThis);
