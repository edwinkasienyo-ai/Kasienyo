(function (global) {
  async function reportContent(filePath, institutionId) {
    const reasons = ["illegal_content", "harassment", "spam", "other"];
    const reason = prompt(`Reason (${reasons.join("/")}):`, "illegal_content");
    if (!reason || !reasons.includes(reason)) return;
    const details = prompt("Additional details (optional):") || "";
    const token = String(localStorage.getItem("token") || "").trim();
    const res = await fetch("/api/public/content-reports", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({
        reported_file_path: filePath,
        reason,
        details,
        institution_id: Number(institutionId || 0) || null,
        source: "user_report_button"
      })
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || "Report failed.");
    const msg = reason === "illegal_content"
      ? "Urgent report submitted. Security team notified."
      : "Report submitted. Thank you.";
    if (global.imisNotify) global.imisNotify(msg, "success");
    else alert(msg);
    return body;
  }

  function renderReportButton(filePath, institutionId) {
    const fp = String(filePath || "").replace(/'/g, "\\'");
    const inst = Number(institutionId || 0) || 0;
    return `<button type="button" class="imis-report-content-btn" data-report-path="${fp}" data-report-inst="${inst}"
      title="Report this content"><i class="fa fa-flag"></i> Report</button>`;
  }

  function wireReportButtons(root) {
    (root || document).querySelectorAll("[data-report-path]").forEach((btn) => {
      if (btn.dataset.reportWired === "1") return;
      btn.dataset.reportWired = "1";
      btn.addEventListener("click", () => {
        void reportContent(btn.getAttribute("data-report-path"), btn.getAttribute("data-report-inst"));
      });
    });
  }

  global.IMIS_REPORT_CONTENT = { reportContent, renderReportButton, wireReportButtons };
})(typeof window !== "undefined" ? window : globalThis);
