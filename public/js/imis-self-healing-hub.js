/**
 * IMIS Self-Healing & System Intelligence Center (rev306).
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

  function kpiCard(label, value, tone = "ok") {
    return `<div class="imis-sh306-kpi imis-sh306-kpi--${tone}">
      <span class="imis-sh306-kpi__label">${esc(label)}</span>
      <span class="imis-sh306-kpi__value">${esc(String(value ?? "—"))}</span>
    </div>`;
  }

  function iconBtn(action, icon, title) {
    return `<button type="button" class="imis-sh306-icon-btn" data-sh-action="${esc(action)}" title="${esc(title)}" aria-label="${esc(title)}">${icon}</button>`;
  }

  async function renderDashboardSection(mount) {
    const data = await api("/api/self-healing/dashboard");
    const demoNote = data.demo_mode
      ? `<p class="small-note imis-sh306-demo">Demo data shown — live scan results appear after the first health cycle.</p>`
      : "";
    const scan = data.last_scan || {};
    const apiStatus = scan.api?.status || "unknown";
    const dbStatus = scan.database?.status || "unknown";
    const modStatus = scan.modules?.status || "unknown";
    mount.innerHTML = `${demoNote}
      <section class="imis-sh306-section">
        <h4 class="imis-sh306-section__title">Error Intelligence Dashboard</h4>
        <div class="imis-kpi-strip imis-sh306-row">
          ${kpiCard("API Health", apiStatus, apiStatus === "healthy" ? "ok" : "warn")}
          ${kpiCard("Database", dbStatus, dbStatus === "healthy" ? "ok" : "bad")}
          ${kpiCard("Modules", modStatus, modStatus === "healthy" ? "ok" : "warn")}
          ${kpiCard("Open Errors", (data.detected_errors || []).length, "neutral")}
          ${kpiCard("Scan Interval", `${Math.round((data.scan_interval_ms || 30000) / 1000)}s`, "neutral")}
        </div>
        <div class="imis-sh306-row">
          ${iconBtn("scan", "🔍", "Run health scan now")}
          ${iconBtn("auto-repair", "🩹", "Run safe auto-repair cycle")}
          ${iconBtn("refresh", "↻", "Refresh dashboard")}
        </div>
        <p class="imis-sh306-meta">Last scan: ${esc(scan.scanned_at || "—")} • Automated detection every 30s (background service)</p>
      </section>
      <section class="imis-sh306-section">
        <h4 class="imis-sh306-section__title">Health Monitors</h4>
        <div class="imis-kpi-strip imis-sh306-row">
          ${kpiCard("API Checks", (scan.api?.checks || []).length, "neutral")}
          ${kpiCard("DB Latency", `${scan.database?.latency_ms ?? "—"} ms`, dbStatus === "healthy" ? "ok" : "bad")}
          ${kpiCard("Module Errors", (scan.modules?.error_modules || []).length, "warn")}
          ${kpiCard("Failed API Checks", scan.api?.failed_count ?? 0, "warn")}
        </div>
      </section>
      <section class="imis-sh306-section">
        <h4 class="imis-sh306-section__title">Self-Healing Rules Engine</h4>
        <div class="imis-sh306-rules">${(data.rules || [])
          .map(
            (r) =>
              `<div class="imis-sh306-rule"><strong>${esc(r.id)}</strong> — ${esc(r.trigger)} → ${esc(r.action)} ${r.auto ? "(auto)" : "(manual)"}</div>`
          )
          .join("")}</div>
      </section>
      <section class="imis-sh306-section">
        <h4 class="imis-sh306-section__title">Recovery Actions Log</h4>
        <div class="imis-sh306-log">${(data.recovery_log || [])
          .slice(0, 8)
          .map((row) => `<div>${esc(row.at)} • ${esc(row.action)} • ${row.success ? "OK" : "FAIL"}</div>`)
          .join("") || "<span>No recovery actions yet.</span>"}</div>
      </section>
      <section class="imis-sh306-section">
        <h4 class="imis-sh306-section__title">Repair History</h4>
        <div class="imis-sh306-log">${(data.repair_history || [])
          .slice(0, 10)
          .map((row) => `<div>${esc(row.at)} • ${esc(row.action)} • ${row.success ? "OK" : "FAIL"}</div>`)
          .join("") || "<span>No repairs recorded.</span>"}</div>
      </section>`;
  }

  async function renderErrorResolutionSection(mount) {
    mount.innerHTML = `
      <section class="imis-sh306-section">
        <h4 class="imis-sh306-section__title">Error Resolution Center</h4>
        <p class="imis-sh306-meta">Paste an error message or stack trace. IMIS matches against logs and suggests safe fixes only.</p>
        <p class="small-note imis-sh306-demo">Try the sample error below, then click Analyze error.</p>
        <div class="imis-sh306-form">
          <label>Module (optional)</label>
          <input type="text" id="imisShModuleKey" placeholder="e.g. admission, system-ops-center" value="security-emergency" />
          <label>Error text</label>
          <textarea id="imisShErrorText" rows="8" placeholder="Paste console error, API response, or stack trace">Error: Cannot read properties of null (reading 'innerHTML') at renderSecurityOperationsHub — moduleContent missing. Fallback: mount hub into #formArea.</textarea>
        </div>
        <div class="imis-sh306-row">
          ${iconBtn("analyze", "🧠", "Analyze error")}
          ${iconBtn("simulate", "🧪", "Simulate safe actions")}
          ${iconBtn("report", "📄", "Generate report")}
        </div>
        <div id="imisShAnalysisResult" class="imis-sh306-analysis"><p class="imis-sh306-meta">Analysis output appears here.</p></div>
      </section>`;
  }

  async function handleAction(action, host, options) {
    const mount = host.querySelector("#imisSelfHealingMount");
    if (!mount) return;
    if (action === "refresh") {
      await renderSelfHealingHub(options);
      return;
    }
    if (action === "scan") {
      const result = await api("/api/self-healing/scan", { method: "POST", body: JSON.stringify({}) });
      notify(result.message || "Scan complete.", "success");
      await renderSelfHealingHub(options);
      return;
    }
    if (action === "auto-repair") {
      const result = await api("/api/self-healing/auto-repair", { method: "POST", body: JSON.stringify({}) });
      notify(result.message || "Auto-repair complete.", "success");
      await renderSelfHealingHub(options);
      return;
    }
    if (action === "analyze" || action === "simulate" || action === "report") {
      const errorText = document.getElementById("imisShErrorText")?.value || "";
      const moduleKey = document.getElementById("imisShModuleKey")?.value || "";
      const out = document.getElementById("imisShAnalysisResult");
      if (!String(errorText).trim()) {
        notify("Paste error text first.", "warn");
        return;
      }
      if (action === "analyze") {
        const analysis = await api("/api/self-healing/analyze", {
          method: "POST",
          body: JSON.stringify({ error_text: errorText, module_key: moduleKey })
        });
        const steps = (analysis?.diagnostics?.suggested_steps || []).map((s) => `<li>${esc(s)}</li>`).join("");
        const logs = (analysis?.matched_log_lines || [])
          .slice(0, 6)
          .map((l) => `<code>${esc(l.line)}</code>`)
          .join("<br/>");
        const safe = (analysis?.safe_actions || [])
          .map(
            (a) =>
              `<button type="button" class="imis-sh306-icon-btn" data-sh-repair="${esc(a.id)}" title="${esc(a.label)}">🩹</button>`
          )
          .join("");
        if (out) {
          out.innerHTML = `<p><strong>Diagnosis:</strong> ${esc(analysis?.diagnostics?.diagnosis || "—")}</p>
            <p><strong>Severity:</strong> ${esc(analysis?.diagnostics?.severity || "—")}</p>
            <ul>${steps || "<li>No steps</li>"}</ul>
            <p><strong>Log matches:</strong><br/>${logs || "None"}</p>
            <div class="imis-sh306-row">${safe || "<span>No safe auto-actions suggested.</span>"}</div>`;
        }
        notify("Analysis complete.", "success");
        return;
      }
      if (action === "simulate") {
        const analysis = await api("/api/self-healing/analyze", {
          method: "POST",
          body: JSON.stringify({ error_text: errorText, module_key: moduleKey })
        });
        const ids = (analysis?.safe_actions || []).map((a) => a.id);
        const sim = await api("/api/self-healing/simulate", {
          method: "POST",
          body: JSON.stringify({ actions: ids })
        });
        if (out) out.innerHTML = `<pre>${esc(JSON.stringify(sim, null, 2))}</pre>`;
        notify("Simulation complete (no changes applied).", "info");
        return;
      }
      if (action === "report") {
        const pack = await api("/api/self-healing/report", {
          method: "POST",
          body: JSON.stringify({ error_text: errorText, module_key: moduleKey })
        });
        if (out) out.innerHTML = `<pre>${esc(JSON.stringify(pack.report, null, 2))}</pre>`;
        notify("Report generated.", "success");
      }
    }
  }

  async function renderSelfHealingHub(options = {}) {
    const focus = String(options?.selfHealingFocus || options?.securityFocus || "dashboard").toLowerCase();
    const fromSecurity =
      String(global.currentSidebarSubmoduleId || options?.selfHealingSubId || "") === "sec-self-healing" ||
      String(options?.securitySubId || "") === "sec-self-healing";
    const sidebarId = fromSecurity ? "enterprise-security" : "enterprise-control";
    const parentTitle = fromSecurity ? "Security & Audit" : "Control Center";
    const title =
      focus === "error-resolution" || focus === "error-resolution-center"
        ? "Error Resolution Center"
        : fromSecurity
          ? "Self-Healing & Error Intelligence"
          : "Self-Healing & System Intelligence Center";
    const host =
      global.IMIS_HUB_MOUNT?.prepareHubMount({
        sidebarId,
        parentTitle,
        title,
        statusMessage: `${title} loaded.`
      }) || document.getElementById("formArea");
    if (!host) return;
    host.innerHTML = `<div class="imis-sh306-hub imis-readable-panel">
      <div class="section-card-header hub-section-title"><h3>${esc(title)}</h3>
        <p class="small-note">Automated health scans every 30s • Safe auto-repair only (cache, permissions, queue, connection retry)</p></div>
      <div id="imisSelfHealingMount"><p class="small-note">Loading…</p></div>
    </div>`;
    const mount = document.getElementById("imisSelfHealingMount");
    try {
      if (focus === "error-resolution" || focus === "error-resolution-center") {
        await renderErrorResolutionSection(mount);
      } else {
        await renderDashboardSection(mount);
      }
      host.querySelectorAll("[data-sh-action]").forEach((btn) => {
        btn.addEventListener("click", () => handleAction(btn.getAttribute("data-sh-action"), host, options));
      });
      host.addEventListener("click", async (evt) => {
        const repairBtn = evt.target.closest("[data-sh-repair]");
        if (!repairBtn) return;
        const action = repairBtn.getAttribute("data-sh-repair");
        try {
          await api("/api/self-healing/auto-repair", {
            method: "POST",
            body: JSON.stringify({ action })
          });
          notify(`Safe repair "${action}" executed.`, "success");
        } catch (err) {
          notify(err.message || "Repair failed.", "error");
        }
      });
    } catch (error) {
      mount.innerHTML = `<p class="small-note error">${esc(error.message)}</p>`;
    }
    const tabParent = fromSecurity ? "enterprise-security" : "enterprise-control";
    const subId = fromSecurity
      ? "sec-self-healing"
      : focus === "error-resolution" || focus === "error-resolution-center"
        ? "control-error-resolution"
        : "control-self-healing-intelligence";
    global.injectHorizontalSubmoduleTabs?.(tabParent, options?.selfHealingSubId || subId);
  }

  global.IMIS_SELF_HEALING = { renderSelfHealingHub };
})(typeof window !== "undefined" ? window : globalThis);
