/** TSC Communication Hub — send to institutions (rev551) */
(function (global) {
  function render(host) {
    if (!host) return;
    if (global.IMIS_NATIONAL_COMM_SHARED?.renderCommHub) {
      global.IMIS_NATIONAL_COMM_SHARED.renderCommHub(host, {
        portal: "tsc",
        prefix: "tscComm",
        title: "TSC Communication Hub",
        subtitle: "Send messages to institution leadership (HOI, HOI 2, D/HOI) — email, SMS, dashboard, or combined channels."
      });
      return;
    }
    host.innerHTML = `<p class="small-note">Communication hub scripts failed to load. Hard-refresh the dashboard.</p>`;
  }
  global.IMIS_TSC_COMM_HUB = { render };
})(typeof window !== "undefined" ? window : globalThis);
