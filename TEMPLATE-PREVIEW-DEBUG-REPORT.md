# Template Preview Debug Report — rev120

**Issue:** Template Preview modal opened but content area was empty.

---

## Root cause

1. **Modal visibility conflict** — `#tmplPreviewModal` used the HTML `hidden` attribute together with inline `display:flex`. Browsers apply `display:none !important` for `[hidden]`, and toggling `hidden=false` was unreliable across re-renders.

2. **No loading/error handling** — Preview API failures were uncaught; empty `preview_html` rendered a blank iframe with no feedback.

3. **MIME-blind rendering** — Preview endpoint always did `buffer.toString("utf8")`, which produces empty/garbled content for PDF and DOCX templates.

4. **PDF auth gap** — Direct iframe `src` to `/api/templates/:id/preview-pdf` cannot send JWT `Authorization` headers.

---

## Fix (rev120)

| Area | Fix |
|------|-----|
| Modal | CSS class `.tmpl-preview-modal.is-open` instead of `hidden` attribute |
| UX | Loading spinner, error panel, metadata, refresh, fullscreen |
| API | `templateRenderService.buildTemplatePreview()` — HTML/DOCX/PDF modes |
| DOCX | mammoth.js server-side HTML conversion |
| PDF | Blob fetch with Bearer token → `URL.createObjectURL` in iframe |
| Security | iframe `sandbox="allow-same-origin"`, script strip in sanitizer |

---

## Verify

1. Hard refresh dashboard (Ctrl+F5) — bundle `dash-bundle-rev120-enterprise-otp-templates`
2. Template Management → Exam Layout Samples → **Preview**
3. Expect rendered sample with `Jane Wanjiku`, placeholder highlights, institution header

```bash
curl -H "Authorization: Bearer $TOKEN" http://localhost:5002/api/templates/1/preview
```

Response includes `preview_mode`, `preview_html` or `preview_url`, `sample_data`.
