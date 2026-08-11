/**

 * IMIS Assessment & Academic — shared result-processing screen with action bar

 */

(function (global) {

  "use strict";



  const AA = () => global.IMIS_AA_SHARED;

  const VIEW = () => global.IMIS_AA_SCOPED_VIEW;

  const EXPORT = () => global.IMIS_AA_REPORT_EXPORT;



  async function ensureDeps() {

    if (!VIEW()?.mountScopedScreen) {

      await AA().loadScript(AA().revUrl("/js/modules/assessment-academic/aa-scoped-view.js"));

    }

    if (!global.IMIS_AA_REPORT_ACTIONS?.renderActionBar) {

      await AA().loadScript(AA().revUrl("/js/modules/assessment-academic/reportActionBar.js"));

    }

    if (!EXPORT()?.printHtmlContent) {

      await AA().loadScript(AA().revUrl("/js/modules/assessment-academic/aa-report-export.js"));

    }

  }



  function scopeLabel(scope) {

    if (EXPORT()?.scopeFilterLabel) return EXPORT().scopeFilterLabel(scope);

    const parts = [];

    if (scope?.grade && scope.grade !== "All") parts.push(scope.grade);

    if (scope?.stream) parts.push(`Stream ${scope.stream}`);

    return parts.length ? parts.join(" · ") : "All grades · all streams";

  }



  function buildPrintDocument(title, scope, bodyHtml) {

    const esc = AA().escapeHtml;

    const filterNote = `<p class="small-note"><strong>Scope:</strong> ${esc(scopeLabel(scope))}</p>`;

    return `<div class="aa-panel module-header-card"><h3>${esc(title)}</h3>${filterNote}${bodyHtml || ""}</div>`;

  }



  function downloadHtmlReport(title, scope, bodyHtml) {

    const doc = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${AA().escapeHtml(title)}</title>

      <link rel="stylesheet" href="/css/imis-assessment-academic.css?v=${AA().moduleRev?.()}"></head>

      <body>${buildPrintDocument(title, scope, bodyHtml)}</body></html>`;

    const parts = [title.replace(/\s+/g, "-").toLowerCase()];

    if (scope?.grade && scope.grade !== "All") parts.push(scope.grade.replace(/\s+/g, "-"));

    if (scope?.stream) parts.push(String(scope.stream).replace(/\s+/g, "-"));

    const blob = new Blob([doc], { type: "text/html;charset=utf-8" });

    const a = document.createElement("a");

    a.href = URL.createObjectURL(blob);

    a.download = `${parts.join("-")}.html`;

    document.body.appendChild(a);

    a.click();

    a.remove();

    setTimeout(() => URL.revokeObjectURL(a.href), 5000);

  }



  function wireActionBar(container, scope, lastHtml, title, config) {

    const host = container.querySelector("[data-aa-rp-actions]");

    if (!host || !global.IMIS_AA_REPORT_ACTIONS?.renderActionBar) return;

    const printBody = buildPrintDocument(title, scope, lastHtml);

    global.IMIS_AA_REPORT_ACTIONS.renderActionBar(host, {

      onView: () => {

        const out = container.querySelector("[data-aa-scoped-content]");

        if (out && lastHtml) {

          out.innerHTML = `<div data-aa-rp-actions style="margin-bottom:10px"></div>${EXPORT()?.renderScopeBanner?.(scope) || ""}${lastHtml}`;

          wireActionBar(container, scope, lastHtml, title, config);

        }

      },

      onPrint: () => {

        EXPORT()

          .printHtmlContent(printBody, `${title} — ${scopeLabel(scope)}`)

          .catch(() => alert("Allow pop-ups to print this report."));

      },

      onDownload: async () => {

        if (typeof config.downloadPdf === "function") {

          try {

            await config.downloadPdf(scope);

            return;

          } catch (err) {

            alert(err.message || String(err));

            return;

          }

        }

        downloadHtmlReport(title, scope, lastHtml);

      }

    });

  }



  async function mountResultScreen(container, options, config) {

    await ensureDeps();

    let lastHtml = "";

    let lastScope = null;

    await VIEW().mountScopedScreen(container, options, {

      title: config.title,

      description: config.description,

      loadContent: async (scope, el, root) => {

        lastScope = scope;

        const html = await config.render(scope);

        lastHtml = html;

        el.innerHTML = `<div data-aa-rp-actions style="margin-bottom:10px"></div>${EXPORT()?.renderScopeBanner?.(scope) || ""}${html}`;

        wireActionBar(root || container, scope, html, config.title, config);

      }

    });

  }



  global.IMIS_AA_RESULT_REPORT_SHELL = { mountResultScreen, wireActionBar };

})(typeof window !== "undefined" ? window : globalThis);

