"use strict";

(function initTemplatePreview(global) {
  const sanitize =
    global.TemplateDocumentSecurity?.sanitizePreviewHtml ||
    ((html) => String(html || "").replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ""));

  const escapeHtml =
    global.escapeHtml ||
    ((v) =>
      String(v ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;"));

  function wrapPreviewDocument(html, title = "Template Preview") {
    const body = sanitize(html);
    if (/<!DOCTYPE/i.test(body) || /<html[\s>]/i.test(body)) {
      return body;
    }
    return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><title>${escapeHtml(title)}</title>
<style>body{font-family:"Times New Roman",Times,serif;margin:16px;color:#0f172a;line-height:1.4;}</style></head>
<body>${body}</body></html>`;
  }

  function showHtmlInFrame(frameEl, html, options = {}) {
    if (!frameEl) return { ok: false, error: "Preview frame not found." };
    const content = String(html || "").trim();
    if (!content) {
      frameEl.removeAttribute("src");
      frameEl.srcdoc = `<p style="padding:16px;color:#64748b;">${escapeHtml(options.emptyMessage || "No content to preview.")}</p>`;
      return { ok: false, error: "Empty preview content." };
    }
    frameEl.removeAttribute("src");
    frameEl.srcdoc = wrapPreviewDocument(content, options.title || "Template Preview");
    return { ok: true };
  }

  async function loadPreviewFromApi(frameEl, { apiRequest, templateId, token, htmlFallback = "" }) {
    if (!frameEl) return { ok: false, error: "Preview frame not found." };
    frameEl.removeAttribute("src");
    if (!templateId) {
      if (htmlFallback) return showHtmlInFrame(frameEl, htmlFallback);
      frameEl.srcdoc = "<p style='padding:16px;color:#64748b;'>Select a template or generate a design.</p>";
      return { ok: false, error: "No template selected." };
    }
    try {
      const data = await apiRequest(`/api/templates/${templateId}/preview`);
      if (data?.preview_mode === "pdf" && data?.preview_url) {
        const res = await fetch(data.preview_url, {
          headers: { Authorization: `Bearer ${token()}` }
        });
        if (!res.ok) throw new Error("PDF preview failed.");
        const blob = await res.blob();
        frameEl.src = URL.createObjectURL(blob);
        return { ok: true, preview_mode: "pdf" };
      }
      const html = data?.preview_html || htmlFallback || "";
      if (!String(html).trim()) throw new Error("Preview returned empty content.");
      return showHtmlInFrame(frameEl, html, { title: data?.template?.name });
    } catch (err) {
      frameEl.srcdoc = `<p style="color:#dc2626;padding:16px;">${escapeHtml(err.message || "Preview failed.")}</p>`;
      return { ok: false, error: err.message || "Preview failed." };
    }
  }

  global.TemplatePreview = {
    wrapPreviewDocument,
    showHtmlInFrame,
    loadPreviewFromApi
  };
})(window);
