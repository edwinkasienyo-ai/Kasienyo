/**
 * Institution letterhead renderer — matches Provisional Merit List design.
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

  function normalizeList(values = []) {
    const seen = new Set();
    return (Array.isArray(values) ? values : [values])
      .map((v) => String(v ?? "").trim())
      .filter(Boolean)
      .filter((v) => {
        const key = v.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }

  function isJoelOmino(ctx = {}) {
    const profile = ctx.exam_profile || {};
    if (profile.composite_merit || profile.letterhead_defaults) return true;
    const name = String(ctx.institution_name || "").toLowerCase();
    const code = String(ctx.institution_code || "").trim();
    return code === "042/CS/001" || /joel\s*omino/.test(name);
  }

  function isWanyama(ctx = {}) {
    const name = String(ctx.institution_name || "").toLowerCase();
    const code = String(ctx.institution_code || "").trim();
    return code === "043/CS/001" || /wanyama/.test(name);
  }

  function resolvePhoneList(ctx = {}, portal = {}) {
    const fromCtx = normalizeList(ctx.institution_phones || ctx.phones || []);
    if (fromCtx.length) return fromCtx;
    const fromPortal = normalizeList(portal.institution_phones || portal.phones || []);
    if (fromPortal.length) return fromPortal;
    const single = String(ctx.phone || portal.phone || portal.institution_phone || "").trim();
    return single ? [single] : [];
  }

  function resolveEmailList(ctx = {}, portal = {}) {
    const fromCtx = normalizeList(ctx.institution_emails || ctx.emails || []);
    if (fromCtx.length) return fromCtx;
    const fromPortal = normalizeList(portal.institution_emails || portal.emails || []);
    if (fromPortal.length) return fromPortal;
    const single = String(ctx.email || portal.email || portal.institution_email || "").trim();
    return single ? [single] : [];
  }

  function extractTownFromPostalAddress(postalAddress = "") {
    const addr = String(postalAddress || "").trim();
    if (!addr) return "";
    const semiParts = addr.split(";").map((part) => part.trim()).filter(Boolean);
    if (semiParts.length > 1) {
      const last = semiParts[semiParts.length - 1];
      if (last && !/^P\.?\s*O\.?\s*BOX/i.test(last)) return last.toUpperCase();
    }
    const commaParts = addr.split(",").map((part) => part.trim()).filter(Boolean);
    if (commaParts.length > 1) {
      const last = commaParts[commaParts.length - 1];
      if (last && !/^\d/.test(last) && !/^P\.?\s*O/i.test(last)) return last.toUpperCase();
    }
    return "";
  }

  function resolveCtx(ctx = {}) {
    const portal = global.portalContext || {};
    const phones = resolvePhoneList(ctx, portal);
    const emails = resolveEmailList(ctx, portal);
    const postalAddress = String(
      ctx.postal_address || portal.postal_address || portal.institution_address || ""
    ).trim();
    const townFromAddress = extractTownFromPostalAddress(postalAddress);
    const merged = {
      institution_id: Number(ctx.institution_id || portal.institution_id || 0),
      institution_name: String(ctx.institution_name || portal.institution_name || "Institution").trim(),
      institution_code: String(ctx.institution_code || portal.institution_code || portal.nemis_code || "").trim(),
      postal_code: String(ctx.postal_code || portal.postal_code || "").trim(),
      postal_address: postalAddress,
      town: String(
        ctx.town || portal.town || townFromAddress || portal.county || "KISUMU"
      ).trim().toUpperCase(),
      phones,
      emails,
      phone: phones.join(" / "),
      email: emails.join(" / "),
      institution_motto: String(ctx.institution_motto || portal.institution_motto || "").trim(),
      letterhead_file_path: String(
        ctx.letterhead_file_path || portal.letterhead_file_path || portal.institution_logo || ""
      ).trim()
    };
    if (isJoelOmino(merged)) {
      const defaults = (ctx.exam_profile || {}).letterhead_defaults || {};
      merged.postal_address = defaults.postal_address || "P.O. Box 4286-40100, Kisumu";
      merged.phones = [defaults.phone || "0748-747-167"];
      merged.emails = [
        defaults.primary_email || "joelominojuniorschool@gmail.com",
        defaults.email || "joelominopri06@yahoo.com"
      ];
      merged.phone = merged.phones[0];
      merged.email = "JOELOMINOJUNIORSCHOOL@GMAIL.COM / joelominopri06@yahoo.com";
      merged.institution_code = merged.institution_code || "042/CS/001";
      merged.town = "KISUMU";
      merged.institution_motto = merged.institution_motto || "Aspire For Excellence";
      if (!merged.letterhead_file_path) merged.letterhead_file_path = "/images/joel-omino-logo.png";
    } else if (isWanyama(merged)) {
      if (!merged.institution_motto) merged.institution_motto = "Strive to Excel";
      if (!merged.postal_address) merged.postal_address = "P. O. BOX 243-40305; MBITA";
      if (!merged.phones.length) merged.phones = ["0720739573", "0143441781"];
      if (!merged.emails.length) {
        merged.emails = ["wanyamaprimary@gmail.com", "wanyamajuniorschool@gmail.com"];
      }
      merged.phone = merged.phones.join(" / ");
      merged.email = merged.emails.join(" / ");
      merged.town = merged.town === "KISUMU" || merged.town === "HOMA BAY" ? "MBITA" : (merged.town || "MBITA");
      merged.institution_code = merged.institution_code || "043/CS/001";
      if (!merged.letterhead_file_path) merged.letterhead_file_path = "/images/wanyama-school-logo.png";
    }
    return merged;
  }

  function canUsePremiumLetterhead() {
    return true;
  }

  function formatPoBox(ctx = {}, options = {}) {
    const explicit = String(options.po_box || "").trim();
    if (explicit) return explicit.toUpperCase();
    const c = resolveCtx(ctx);
    const addr = String(c.postal_address || "").trim();
    if (!addr) return "";
    const poMatch = addr.match(/P\.?\s*O\.?\s*BOX\s*#?\s*(\d+(?:-\d+)?)/i);
    if (poMatch) return `PO BOX ${poMatch[1].toUpperCase()}`;
    if (/^P\.?\s*O\.?\s*BOX/i.test(addr)) return addr.replace(/\./g, "").replace(/\s+/g, " ").toUpperCase().split(";")[0].trim();
    return "";
  }

  function buildMeritStyleContactLine(ctx = {}, options = {}) {
    const resolved = resolveCtx({ ...ctx, ...options });
    const poBox = formatPoBox(resolved, options);
    const town = String(resolved.town || "KISUMU").trim().toUpperCase();
    const parts = [];
    if (poBox) parts.push(poBox);
    if (town && !poBox.includes(town)) parts.push(town);
    const phones = normalizeList(resolved.phones || []);
    const emails = normalizeList(resolved.emails || []);
    if (phones.length) parts.push(`Tel: ${phones.join(" / ")}`);
    if (emails.length) parts.push(`Email: ${emails.join(" / ")}`);
    if (resolved.institution_code) parts.push(`IMIS: ${resolved.institution_code}`);
    return parts.join(" ");
  }

  function resolveInstitutionMotto(ctx = {}) {
    const resolved = resolveCtx(ctx);
    if (resolved.institution_motto) return resolved.institution_motto;
    if (isJoelOmino(resolved)) return "Aspire For Excellence";
    if (isWanyama(resolved)) return "Strive to Excel";
    return "";
  }

  function getCurrentAcademicYear() {
    if (typeof global.getCurrentAcademicYear === "function") return global.getCurrentAcademicYear();
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    return m >= 9 ? `${y}/${y + 1}` : `${y - 1}/${y}`;
  }

  function getCurrentAcademicTerm() {
    if (global.meta?.currentTerm) return String(global.meta.currentTerm);
    const month = new Date().getMonth() + 1;
    if (month >= 1 && month <= 4) return "Term One";
    if (month >= 5 && month <= 8) return "Term Two";
    return "Term Three";
  }

  function buildPremiumLetterheadHtml(options = {}) {
    const ctx = resolveCtx(options);
    const documentTitle = String(options.documentTitle || "LEARNERS MASTER REGISTER").trim().toUpperCase();
    const showDocTitle = options.includeDocumentTitle !== false && documentTitle;
    const academicYear = String(options.academicYear || getCurrentAcademicYear()).trim();
    const term = String(options.term || getCurrentAcademicTerm()).trim();
    const total = Math.max(Number(options.totalCount || options.total || 0), 0);
    const logoSrc = ctx.letterhead_file_path || "";
    const logoBlock = logoSrc
      ? `<div class="lh-logo"><img src="${esc(logoSrc)}" alt="School logo"></div>`
      : `<div class="lh-logo">🎓</div>`;
    const mottoText = resolveInstitutionMotto(ctx);
    const motto = mottoText ? `<div class="lh-motto">"${esc(mottoText)}"</div>` : "";
    const contactLine = buildMeritStyleContactLine(ctx, options);
    const qrSrc = String(options.qrDataUrl || options.qrPngUrl || "").trim();
    const serialNo = String(options.serialNo || "").trim();
    const qrImg = qrSrc
      ? `<img src="${escAttr(qrSrc)}" alt="Official verification QR" class="iml-qr-img">`
      : "";
    const qrBlock = qrImg
      ? `<div class="lh-qr"><div class="qr-box">${qrImg}</div>
      <div class="lh-qr-title">Official Verification</div>
      ${serialNo ? `<div class="lh-qr-serial">${esc(serialNo)}</div>` : ""}
      <div class="lh-qr-label">Scan to Verify — Original</div></div>`
      : "";

    const printDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Africa/Nairobi' });
    const printTime = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Nairobi' });
    const printMetaCenter = `<div class="lh-print-meta lh-print-meta--center"><span>Date: ${esc(printDate)}</span><span>Time: ${esc(printTime)}</span></div>`;

    return `<div class="letterhead">
      <div class="lh-left-stack">${logoBlock}</div>
      <div class="lh-center">
        <div class="lh-school">${esc(ctx.institution_name.toUpperCase())}</div>
        ${motto}
        <div class="lh-contacts"><span>${esc(contactLine)}</span></div>
        ${printMetaCenter}
        ${showDocTitle ? `<div class="lh-doc-title"><div class="title-main">${esc(documentTitle)}</div></div>` : ""}
      </div>
      ${qrBlock}
    </div>
    ${options.includeExamInfo === false ? "" : `<div class="exam-info">
      <div class="ei-item"><div class="ei-label">Academic Year</div><div class="ei-value">${esc(academicYear)}</div></div>
      <div class="ei-item"><div class="ei-label">Term</div><div class="ei-value">${esc(term)}</div></div>
      <div class="ei-item"><div class="ei-label">Total Learners</div><div class="ei-value">${esc(String(total))}</div></div>
    </div>`}`;
  }

  function buildGenericLetterheadHtml(options = {}) {
    return buildPremiumLetterheadHtml(options);
  }

  function buildLetterheadHtml(options = {}) {
    if (canUsePremiumLetterhead(options)) return buildPremiumLetterheadHtml(options);
    return buildGenericLetterheadHtml(options);
  }

  function letterheadPrintStyles() {
    return `
      @import url('https://fonts.googleapis.com/css2?family=Rajdhani:wght@400;500;600;700&family=Inter:wght@300;400;500;600;700&display=swap');
      .iml-page,.iml-page *{box-sizing:border-box;margin:0;padding:0;}
      .iml-page{font-family:'Inter',sans-serif;background:#f0f2f5;color:#1a1a2e;font-size:11px;print-color-adjust:exact;-webkit-print-color-adjust:exact;}
      .iml-page .page{width:100%;max-width:1200px;background:#fff;margin:0 auto;box-shadow:none;}
      .iml-page .letterhead{background:linear-gradient(135deg,#0d1b2e 0%,#1a2a4a 60%,#0d1b2e 100%);padding:14px 20px 10px;display:flex;align-items:center;gap:16px;border-bottom:3px solid #ffa500;}
      .iml-page .lh-left-stack{flex-shrink:0;display:flex;flex-direction:column;align-items:center;gap:4px;min-width:72px;}
      .iml-page .lh-logo{width:72px;height:72px;background:#fff;border-radius:8px;display:flex;align-items:center;justify-content:center;flex-shrink:0;border:2px solid #ffa500;overflow:hidden;padding:2px;}
      .iml-page .lh-print-meta{font-size:7px;color:#aac;text-align:center;line-height:1.25;}
      .iml-page .lh-print-meta--center{display:flex;justify-content:center;gap:12px;margin:4px 0 2px;font-size:8px;color:#aac;}
      .iml-page .lh-print-meta--center span{white-space:nowrap;}
      .iml-page .lh-logo img{width:100%;height:100%;object-fit:contain;display:block;}
      .iml-page .lh-center{flex:1;text-align:center;min-width:0;}
      .iml-page .lh-school{font-family:'Rajdhani',sans-serif;font-size:24px;font-weight:700;color:#ffa500;letter-spacing:1px;text-transform:uppercase;}
      .iml-page .lh-motto{font-size:10px;color:#aac;font-style:italic;margin:1px 0 4px;}
      .iml-page .lh-contacts{font-size:9px;color:#ccc;}
      .iml-page .lh-contacts span{margin:0;}
      .iml-page .lh-doc-title{background:rgba(255,165,0,0.15);border:1px solid #ffa500;border-radius:6px;padding:6px 14px;text-align:center;margin-top:6px;}
      .iml-page .lh-doc-title .title-main{font-family:'Rajdhani',sans-serif;font-size:15px;font-weight:700;color:#ffa500;letter-spacing:1px;text-transform:uppercase;line-height:1.25;}
      .iml-page .lh-qr{flex-shrink:0;text-align:center;max-width:110px;min-width:88px;}
      .iml-page .qr-box{width:72px;height:72px;background:#fff;border-radius:4px;display:flex;align-items:center;justify-content:center;padding:2px;overflow:hidden;border:1px solid #ccc;margin:0 auto;}
      .iml-page .qr-box img,.iml-page .iml-qr-img{max-width:100%;max-height:100%;width:auto;height:auto;display:block;}
      .iml-page .lh-qr-title{font-size:7px;font-weight:700;color:#ffa500;text-transform:uppercase;margin-top:3px;line-height:1.2;}
      .iml-page .lh-qr-serial{font-size:5px;color:#7dd3fc;font-family:monospace;margin-top:1px;word-break:break-all;}
      .iml-page .lh-qr-label{font-size:6px;color:#aac;margin-top:2px;line-height:1.1;}
      .iml-page .exam-info{background:#ffa500;display:flex;flex-wrap:wrap;}
      .iml-page .ei-item{flex:1;min-width:80px;padding:5px 10px;border-right:1px solid rgba(0,0,0,0.15);}
      .iml-page .ei-item:last-child{border-right:none;}
      .iml-page .ei-label{font-size:6.5px;color:#7a4a00;text-transform:uppercase;letter-spacing:0.8px;}
      .iml-page .ei-value{font-size:9.5px;color:#1a1a00;font-weight:700;margin-top:1px;}
      table.admission-register-print{border-collapse:collapse;width:100%;page-break-inside:auto;margin-top:8px;}
      table.admission-register-print thead{display:table-header-group;}
      table.admission-register-print tr{page-break-inside:avoid;page-break-after:auto;}
      table.admission-register-print th,table.admission-register-print td{border:1px solid #333;padding:4px 5px;text-align:left;vertical-align:top;font-size:9px;color:#0d1b2e;}
      table.admission-register-print th{background:#0d1b2e;color:#ffa500;font-family:'Rajdhani',sans-serif;font-weight:700;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
      .admission-register-group-header td{background:#fff;border:0;padding:8px 2px 4px;}
      .admission-register-group-label{color:#cc0000;font-size:11px;text-transform:uppercase;font-weight:700;}
      .admission-register-total-row td{background:#f8fafc;font-weight:700;border-top:1px solid #64748b;}
      .iml-register-principal-spacer{height:2.5in;min-height:72px;page-break-inside:avoid;}
      .iml-register-principal-sig{text-align:center;margin:0 auto 12px;max-width:340px;page-break-inside:avoid;}
      .iml-register-principal-sig-space{height:32px;}
      .iml-register-principal-sig-line{border-top:1.5px solid #0f172a;width:240px;margin:0 auto 8px;}
      .iml-register-principal-sig-name{font-size:11px;font-weight:700;color:#0f172a;font-family:'Rajdhani',sans-serif;text-transform:uppercase;letter-spacing:0.5px;line-height:1.3;}
      .iml-register-principal-sig-title{font-size:9px;font-weight:600;color:#475569;text-transform:uppercase;letter-spacing:0.7px;margin-top:3px;}
      .iml-register-print-footer{display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:12px;margin-top:10px;padding:10px 4px 0;border-top:1px dashed #94a3b8;font-size:9px;color:#0f172a;page-break-inside:avoid;}
      .iml-register-print-footer strong{font-weight:700;color:#0d1b2e;}
      @media print{
        @page{size:A4 landscape;margin:8mm;}
        *{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;}
        body{background:#fff!important;margin:0;}
        .iml-page{background:#fff!important;color:#000!important;}
        .iml-page .page{box-shadow:none;margin:0;width:100%;max-width:none;}
        .iml-page .letterhead{background:#fff!important;color:#000!important;border-bottom:2px solid #000;}
        .iml-page .lh-school,.iml-page .lh-doc-title .title-main{color:#000!important;background:transparent!important;letter-spacing:0.3px!important;}
        .iml-page .lh-motto,.iml-page .lh-contacts,.iml-page .lh-qr-label{color:#333!important;}
        .iml-page .exam-info{background:#fff!important;border:1px solid #000!important;}
        .iml-page .ei-item{background:#fff!important;border-color:#999!important;}
        .iml-page .ei-label,.iml-page .ei-value{color:#000!important;}
      }
    `;
  }

  global.IMIS_INSTITUTION_LETTERHEAD = {
    canUsePremiumLetterhead,
    buildLetterheadHtml,
    buildPremiumLetterheadHtml,
    buildMeritStyleContactLine,
    resolveInstitutionMotto,
    resolveCtx,
    letterheadPrintStyles,
    getCurrentAcademicTerm,
    getCurrentAcademicYear
  };
})(typeof window !== "undefined" ? window : globalThis);
