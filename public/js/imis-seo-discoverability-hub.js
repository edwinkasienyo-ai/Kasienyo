/**
 * IMIS SEO & Discoverability Hub (rev305).
 */
(function (global) {
  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  function notify(msg, tone = "info") {
    if (global.imisNotify) return global.imisNotify(msg, tone);
    alert(msg);
  }

  async function api(path, options = {}) {
    if (typeof request === "function") return request(path, options);
    throw new Error("API unavailable.");
  }

  function barHtml(label, score) {
    const s = Math.min(100, Math.max(0, Number(score) || 0));
    return `<div class="imis-seo-kpi">
      <div class="imis-seo-kpi__label">${esc(label)}</div>
      <div class="imis-seo-kpi__value">${s}%</div>
      <div class="imis-seo-bar"><div class="imis-seo-bar__fill" style="width:${s}%"></div></div>
    </div>`;
  }

  function checksHtml(checks = []) {
    if (!checks.length) return `<p class="imis-seo-detail">No checks.</p>`;
    return checks
      .map(
        (c) =>
          `<div class="imis-seo-check imis-seo-check--${c.ok ? "ok" : "fail"}">${c.ok ? "✓" : "✗"} ${esc(c.label || c.id)}</div>`
      )
      .join("");
  }

  async function loadSection(path) {
    try {
      return await api(path);
    } catch (err) {
      return { error: err.message };
    }
  }

  async function runAction(path, label) {
    const result = await api(path, { method: "POST", body: JSON.stringify({}) });
    notify(result.message || `${label} completed.`, "success");
    return result;
  }

  async function renderSeoDiscoverabilityHub(options = {}) {
    const host =
      global.IMIS_HUB_MOUNT?.prepareHubMount({
        sidebarId: "enterprise-control",
        parentTitle: "Control Center",
        title: "SEO & Discoverability",
        statusMessage: "SEO & Discoverability loaded."
      }) || document.getElementById("formArea");
    if (!host) return;
    host.innerHTML = `<div class="imis-seo-hub imis-readable-panel"><div class="section-card-header hub-section-title"><h3>SEO &amp; Discoverability</h3>
      <p class="small-note">Domain, SSL, sitemap, Search Console readiness for www.theimis.com</p></div>
      <div id="imisSeoMount"><p class="small-note">Loading SEO dashboard…</p></div></div>`;
    const mount = document.getElementById("imisSeoMount");
    try {
      const dash = await api("/api/seo/dashboard");
      const kpis = dash.kpis || {};
      const troubleshooting = await loadSection("/api/seo/indexing-troubleshooting");
      const dns = await loadSection("/api/seo/dns-audit");
      const ssl = await loadSection("/api/seo/ssl-audit");
      const sitemap = await loadSection("/api/seo/sitemap-audit");
      const robots = await loadSection("/api/seo/robots-audit");
      const structured = await loadSection("/api/seo/structured-data-audit");
      const gsc = dash.gsc || {};

      mount.innerHTML = `
        <section class="imis-seo-section">
          <h4 class="imis-seo-section__title">SEO Health Dashboard</h4>
          <div class="imis-seo-kpi-row">
            ${barHtml("Overall", kpis.overall_health)}
            ${barHtml("DNS", kpis.dns)}
            ${barHtml("SSL", kpis.ssl)}
            ${barHtml("Sitemap", kpis.sitemap_urls ? Math.min(100, kpis.sitemap_urls * 5) : 0)}
            ${barHtml("Robots", kpis.robots)}
            ${barHtml("Structured Data", kpis.structured)}
            ${barHtml("Branding", kpis.branding)}
            ${barHtml("Keywords", kpis.keyword_average)}
          </div>
        </section>

        <div class="imis-seo-grid-2">
          <section class="imis-seo-panel">
            <h4 class="imis-seo-section__title">Domain &amp; DNS Audit Center</h4>
            ${checksHtml(dns.checks)}
            <p class="imis-seo-detail">Score: ${esc(String(dns.health_score ?? "—"))}%</p>
          </section>
          <section class="imis-seo-panel">
            <h4 class="imis-seo-section__title">SSL &amp; HTTPS Audit</h4>
            ${(ssl.certificates || [])
              .map(
                (c) =>
                  `<p class="imis-seo-detail">${esc(c.host)}: ${c.error ? esc(c.error) : `valid ${esc(c.days_remaining)}d`}</p>`
              )
              .join("")}
            ${checksHtml(ssl.checks)}
          </section>
          <section class="imis-seo-panel">
            <h4 class="imis-seo-section__title">Sitemap Management Center</h4>
            <p class="imis-seo-detail">URLs: ${esc(String(sitemap.url_count ?? 0))}</p>
            ${checksHtml(sitemap.checks)}
          </section>
          <section class="imis-seo-panel">
            <h4 class="imis-seo-section__title">Robots.txt Audit</h4>
            ${checksHtml(robots.checks)}
          </section>
          <section class="imis-seo-panel">
            <h4 class="imis-seo-section__title">Structured Data Center</h4>
            <p class="imis-seo-detail">JSON-LD blocks: ${esc(String(structured.json_ld?.length ?? 0))}</p>
            ${checksHtml(structured.checks)}
          </section>
          <section class="imis-seo-panel">
            <h4 class="imis-seo-section__title">Website Branding Audit</h4>
            <p class="imis-seo-detail">Title: ${esc((await loadSection("/api/seo/branding-audit")).title || "—")}</p>
          </section>
          <section class="imis-seo-panel">
            <h4 class="imis-seo-section__title">Search Discoverability / Meta Data</h4>
            <p class="imis-seo-detail">Canonical: https://www.theimis.com/</p>
            <p class="imis-seo-detail">GSC meta: ${gsc.google_verification_meta_ready ? "Ready" : "Configure GOOGLE_SITE_VERIFICATION"}</p>
            <p class="imis-seo-detail">Bing meta: ${gsc.bing_verification_meta_ready ? "Ready" : "Configure BING_SITE_VERIFICATION"}</p>
          </section>
          <section class="imis-seo-panel">
            <h4 class="imis-seo-section__title">Keyword Optimization Center</h4>
            ${(dash.keywords?.scores || [])
              .slice(0, 6)
              .map((k) => `<div class="imis-seo-detail">${esc(k.keyword)}: ${esc(String(k.score))}%</div>`)
              .join("")}
          </section>
        </div>

        <section class="imis-seo-section">
          <h4 class="imis-seo-section__title">Search Performance Center</h4>
          <div class="imis-seo-placeholder">
            <strong>Google Search Console setup</strong>
            <ol>
              <li>Add property https://www.theimis.com in Search Console</li>
              <li>Copy verification token to env <code>GOOGLE_SITE_VERIFICATION</code></li>
              <li>Submit sitemap: https://www.theimis.com/sitemap.xml</li>
              <li>Repeat for Bing Webmaster (<code>BING_SITE_VERIFICATION</code>)</li>
            </ol>
          </div>
        </section>

        <section class="imis-seo-section">
          <h4 class="imis-seo-section__title">Indexing Troubleshooting Report</h4>
          <div class="imis-seo-list">
            <strong>Root causes</strong>
            <ul>${(troubleshooting.root_causes || []).map((r) => `<li>${esc(r)}</li>`).join("") || "<li>None detected in-app.</li>"}</ul>
            <strong>External actions</strong>
            <ul>${(troubleshooting.external_actions || []).map((a) => `<li>${esc(a)}</li>`).join("")}</ul>
          </div>
        </section>

        <section class="imis-seo-section">
          <h4 class="imis-seo-section__title">Administrator Action Center</h4>
          <div class="imis-seo-action-row">
            <button type="button" class="imis-seo-btn imis-seo-btn--primary" data-seo-action="sitemap">Regenerate Sitemap</button>
            <button type="button" class="imis-seo-btn" data-seo-action="metadata">Regenerate Metadata</button>
            <button type="button" class="imis-seo-btn" data-seo-action="full-audit">Run Full Audit</button>
          </div>
        </section>`;

      mount.querySelectorAll("[data-seo-action]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const action = btn.getAttribute("data-seo-action");
          try {
            if (action === "sitemap") await runAction("/api/seo/actions/regenerate-sitemap", "Sitemap");
            if (action === "metadata") await runAction("/api/seo/actions/regenerate-metadata", "Metadata");
            if (action === "full-audit") await runAction("/api/seo/actions/run-full-audit", "Full audit");
            await renderSeoDiscoverabilityHub(options);
          } catch (err) {
            notify(err.message || "Action failed.", "error");
          }
        });
      });
    } catch (error) {
      mount.innerHTML = `<p class="small-note error">${esc(error.message)}</p>`;
    }
    global.injectHorizontalSubmoduleTabs?.("enterprise-control", options?.seoSubId || "control-seo-discoverability");
  }

  global.IMIS_SEO_DISCOVERABILITY = { renderSeoDiscoverabilityHub };
})(typeof window !== "undefined" ? window : globalThis);
