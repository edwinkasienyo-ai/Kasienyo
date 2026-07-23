# Copy-paste this into Claude to start dashboard redesign

---

You are redesigning the **IMIS Basic Education** operational dashboard UI. I have attached the complete dashboard export folder.

## Your task

Redesign the **outlook and entire display** of all nine primary dashboards:

1. Enterprise (navy + gold)
2. Institution (royal blue)
3. Ministry / MoE (green)
4. TSC (purple)
5. Finance (dark green)
6. HR (indigo)
7. Teacher (emerald)
8. Parent (orange)
9. BOM (maroon + gold)

## Design goals

- **Horizontal, dense layout** — minimal wasted white space; widgets edge-to-edge in a card grid (EduDash-inspired).
- **Light cream/gold palette** for institution/enterprise preview (readable text, high contrast).
- **Single global Refresh** — no per-widget refresh buttons in demo mode.
- **Full learning area names** on "Strength per Learning area" strip (not abbreviations).
- **Widget order** must follow `01-WIDGET-ORDER.md` unless I approve changes.
- **Responsive:** 4 → 2 → 1 columns on smaller viewports.

## Files you must edit

| Priority | File | What to change |
|----------|------|----------------|
| 1 | `public/css/imis-dashboard-intel-rev270.css` | Grid, cards, metrics, colors, typography, spacing |
| 2 | `public/js/imis-dashboard-intelligence.js` | `build*Layout` HTML structure, `metricCard`, `chartCard` |
| 3 | `public/enterprise-shell.css` | Header + sidebar chrome |
| 4 | `public/js/imis-dashboard-themes.js` | Theme tokens and accent colors |
| 5 | `public/dashboard.html` | Shell markup only if header structure changes |

Do **not** rewrite `public/dashboard.js` unless necessary — it is 1.2MB of module routing.

## Key DOM structure

```html
<div class="dash-intel-canvas dash-intel-v2">
  <div class="dash-intel-grid-row dash-intel-grid-row--4">...</div>
  <section class="dash-intel-chart-card" data-chart-id="...">...</section>
</div>
```

## Output format

For each change, provide:

1. **Visual description** of the new look (before/after).
2. **Complete file diffs** or full replaced sections (CSS + JS).
3. **Screenshot mockup** description or HTML/CSS prototype if helpful.

## Constraints

- Keep all `data-chart-id` values — charts bind by ID.
- Keep `BUILDERS` scope keys unchanged.
- Preserve demo mode via `IMIS_DASHBOARD_DEMO.useDashboardDemoFill()`.
- Do not remove Finance/HR/TSC hub sections on institution dashboard.

Start by proposing a **unified design system** (colors, spacing scale, card header style, metric tile style), then apply to **Institution** and **Enterprise** dashboards first.
