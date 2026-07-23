"use strict";

/** Examination archives submodule — dashboard legacy renderer owns UI; this stub satisfies the loader. */
async function init_archives() {
  const panel = document.getElementById("examMgmtSubmodulePanel");
  if (panel && !panel.innerHTML.trim() && typeof window.renderExamArchivePanel === "function") {
    panel.innerHTML = window.renderExamArchivePanel();
    if (typeof window.wireExamArchivePanel === "function") {
      await window.wireExamArchivePanel();
    }
  }
}

window.init_archives = init_archives;
