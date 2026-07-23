/**
 * IMIS — Disable all client-side demo fallbacks (rev373).
 * Load after dashboard/exam scripts; forces empty states instead of fabricated demo rows.
 */
(function (global) {
  global.IMIS_DISABLE_ALL_DEMOS = true;

  if (global.IMIS_DASHBOARD_DEMO) {
    global.IMIS_DASHBOARD_DEMO.useDashboardDemoFill = () => false;
    global.IMIS_DASHBOARD_DEMO.canUseDashboardDemo = () => false;
    if (typeof global.IMIS_DASHBOARD_DEMO.applyDemoFill === "function") {
      global.IMIS_DASHBOARD_DEMO.applyDemoFill = (stats, data) => ({ stats: stats || {}, data: data || {} });
    }
  }

  const wf = global.IMIS_EXAM_WORKFLOW;
  if (wf && typeof wf.render === "function") {
    const origWire = wf.wire;
    wf.wire = function (root, tab) {
      if (typeof origWire === "function") return origWire(root, tab);
    };
  }

  global.__admissionParentDemoRows = [];
  global.__admissionOnlineInboxById = global.__admissionOnlineInboxById || {};
})((typeof window !== "undefined" ? window : globalThis));
