"use strict";

(function initTemplateGenerator(global) {
  const MIN_HTML_LEN = 80;

  function extractGeneratedHtml(data) {
    if (!data || typeof data !== "object") return "";
    return String(
      data.html || data.html_content || data.preview_html || data.rendered_html || ""
    ).trim();
  }

  function isNonEmptyHtml(html) {
    const text = String(html || "").trim();
    return text.length >= MIN_HTML_LEN && (text.includes("<") || text.length >= 200);
  }

  function ensureDocumentHtml(html, title = "IMIS Template") {
    const body = String(html || "").trim();
    if (!body) return "";
    if (/<!DOCTYPE/i.test(body) || /<html[\s>]/i.test(body)) return body;
    const safeTitle = String(title || "IMIS Template").replace(/</g, "");
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${safeTitle}</title>
  <style>
    body { font-family: "Times New Roman", Times, serif; margin: 24px; color: #111; line-height: 1.4; }
  </style>
</head>
<body>
${body}
</body>
</html>`;
  }

  function downloadHtmlFile(html, filename = "template.html") {
    const doc = ensureDocumentHtml(html, filename.replace(/\.[^.]+$/, ""));
    if (!isNonEmptyHtml(doc)) {
      throw new Error("Nothing to download — generate a template first.");
    }
    const blob = new Blob([doc], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = /\.html?$/i.test(filename) ? filename : `${filename}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function generateDesign(apiRequest, { templateType, moduleKey, instructions = "" }) {
    if (!templateType) throw new Error("template_type is required.");
    const data = await apiRequest("/api/templates/ai-generate", {
      method: "POST",
      body: JSON.stringify({
        template_type: templateType,
        module_key: moduleKey,
        instructions
      })
    });
    const html = extractGeneratedHtml(data);
    if (!isNonEmptyHtml(html)) {
      throw new Error(
        data?.error || "Generation returned empty content. Check server logs or reseed templates."
      );
    }
    return {
      html: ensureDocumentHtml(html, templateType),
      source: data?.source || "unknown",
      raw: data
    };
  }

  async function redesignTemplate(apiRequest, { templateType, moduleKey, currentHtml, instructions = "" }) {
    if (!templateType) throw new Error("template_type is required.");
    const data = await apiRequest("/api/templates/ai-redesign", {
      method: "POST",
      body: JSON.stringify({
        template_type: templateType,
        module_key: moduleKey,
        current_html: currentHtml,
        instructions
      })
    });
    const html = extractGeneratedHtml(data);
    if (!isNonEmptyHtml(html)) {
      throw new Error(data?.error || "Redesign returned empty content.");
    }
    return {
      html: ensureDocumentHtml(html, templateType),
      source: data?.source || "unknown",
      raw: data
    };
  }

  global.TemplateGenerator = {
    extractGeneratedHtml,
    isNonEmptyHtml,
    ensureDocumentHtml,
    downloadHtmlFile,
    generateDesign,
    redesignTemplate
  };
})(window);
