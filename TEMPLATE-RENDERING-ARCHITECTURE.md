# Template Rendering Architecture — rev120

---

## Flow

```
document_templates (DB)
        ↓
documentTemplateService.readTemplateFile()
        ↓
templateRenderService.buildTemplatePreview()
        ↓
  ┌─────┴─────┬─────────────┐
  HTML      DOCX          PDF
  │           │             │
  placeholders  mammoth    preview-pdf endpoint
  + sanitize    → HTML      → blob iframe
        ↓
  hub.js modal (srcdoc or blob URL)
```

---

## Sample data

`buildSamplePreviewData()` injects:

- `{{student_name}}`, `{{admission_number}}`, `{{mean_score}}`
- `{{school_logo}}`, `{{institution_name}}`, `{{qr_code}}`
- Section placeholders `{{section_a}}`, `{{section_b}}`, `{{section_c}}`

---

## API endpoints

| Route | Purpose |
|-------|---------|
| `GET /api/templates/:id/preview` | JSON preview payload |
| `GET /api/templates/:id/preview-pdf` | Inline PDF bytes (auth required) |
| `GET /api/templates/:id/download` | Original file download |

---

## Preview modes

| `preview_mode` | Client rendering |
|----------------|------------------|
| `html` | iframe `srcdoc` with sanitized HTML |
| `pdf` | Authenticated blob → iframe `src` |
| `fallback` | DOCX error message + download link |

---

## Security

- HTML: strip `<script>`, inline event handlers, `javascript:` URLs
- iframe: `sandbox="allow-same-origin"` (no scripts)
- Optional watermark via `?watermark=1`

---

## Cache

Active template cache: `TEMPLATE_CACHE_TTL_MS` (default 60s) in `templateRenderService.js`.
