/**

 * IMIS Assessment & Academic — shared View / Print / Download action bar

 */

(function (global) {

  "use strict";



  const AA = () => global.IMIS_AA_SHARED;



  function isViewOnlyDev() {

    return AA()?.isSystemDeveloperViewOnly?.() === true;

  }



  function renderActionBar(container, { onView, onPrint, onDownload, labelView, labelPrint, labelDownload } = {}) {

    if (!container) return;

    const viewOnly = isViewOnlyDev();

    container.innerHTML = `

      <div class="aa-report-actions">

        <button type="button" class="aa-btn-view">${labelView || "View"}</button>

        ${viewOnly ? "" : `<button type="button" class="aa-btn-print">${labelPrint || "Print"}</button>`}

        ${viewOnly ? "" : `<button type="button" class="aa-btn-download">${labelDownload || "Download PDF"}</button>`}

        ${viewOnly ? `<span class="small-note aa-view-only-note">System Developer: view only</span>` : ""}

      </div>`;

    const viewBtn = container.querySelector(".aa-btn-view");

    const printBtn = container.querySelector(".aa-btn-print");

    const dlBtn = container.querySelector(".aa-btn-download");

    if (viewBtn && typeof onView === "function") viewBtn.onclick = onView;

    if (printBtn) {

      printBtn.onclick = () => {

        if (typeof onView === "function") onView();

        if (typeof onPrint === "function") onPrint();

        else global.print?.();

      };

    }

    if (dlBtn && typeof onDownload === "function") dlBtn.onclick = onDownload;

  }



  global.IMIS_AA_REPORT_ACTIONS = { renderActionBar, isViewOnlyDev };

  if (global.IMIS_AA_SHARED) {

    global.IMIS_AA_SHARED.renderActionBar = renderActionBar;

  }

})(typeof window !== "undefined" ? window : globalThis);


