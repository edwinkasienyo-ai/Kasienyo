"use strict";

/** Strip scripts and inline handlers from preview HTML (client-side safety net). */
function sanitizePreviewHtml(html) {
  let output = String(html || "");
  output = output.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "");
  output = output.replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  output = output.replace(/javascript:/gi, "");
  return output;
}

window.TemplateDocumentSecurity = {
  sanitizePreviewHtml
};
