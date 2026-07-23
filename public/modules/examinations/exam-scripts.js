function init_exam_scripts() {
  console.log("[THE IMIS] Exam Scripts Initialized");

  const panel =
    document.getElementById("examMgmtSubmodulePanel");

  if (!panel) return;

  panel.innerHTML = `
    <div class="exam-enterprise-shell">
      <h2>Exam Scripts Management</h2>
      <p>
        Secure learner scripts, AI marking,
        QR retrieval, moderation,
        and assessment workflow.
      </p>
    </div>
  `;
}

window.init_exam_scripts =
  init_exam_scripts;