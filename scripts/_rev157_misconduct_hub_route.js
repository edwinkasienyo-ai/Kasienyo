async function renderMisconductTrackModule(options = {}) {
  currentModule = "misconduct-track";
  currentEditId = null;
  stopDashboardAutoRefresh();
  syncDashboardChrome();
  setActiveSidebarButton("misconduct-track");
  document.getElementById("moduleTitle").textContent = "Misconduct & Indiscipline Track";
  document.getElementById("cards").innerHTML = "";
  const formArea = document.getElementById("formArea");
  formArea.innerHTML = `<div id="misconductTrackHubHost" class="submodule-section-gold"></div>`;
  document.getElementById("tableHead").innerHTML = "";
  document.getElementById("tableBody").innerHTML = "";
  const tableAreaMain = document.querySelector(".main-content .table-area");
  if (tableAreaMain) tableAreaMain.style.display = "none";
  const host = document.getElementById("misconductTrackHubHost");
  if (typeof window.renderMisconductTrackHub === "function") {
    await window.renderMisconductTrackHub(host, options);
  } else {
    host.innerHTML = `<div class="form-notice error">Misconduct hub script did not load. Hard refresh (Ctrl+F5).</div>`;
  }
  applyCompactIconButtons(formArea);
}

  if (targetModule === "misconduct-track") return renderMisconductTrackModule(options);
