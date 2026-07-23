"use strict";

/** Client-side placeholder helper — server rendering is authoritative (templateRenderService). */
function renderPlaceholders(content, data = {}) {
  let output = String(content || "");
  Object.entries(data || {}).forEach(([key, rawValue]) => {
    const value = rawValue === null || rawValue === undefined ? "" : String(rawValue);
    const pattern = new RegExp(`\\{\\{\\s*${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\}\\}`, "gi");
    output = output.replace(pattern, value);
  });
  return output;
}

window.TemplateEngine = {
  renderPlaceholders,
  apiBase: "/api/templates",
  Generator: window.TemplateGenerator,
  Preview: window.TemplatePreview,
  Security: window.TemplateDocumentSecurity
};
