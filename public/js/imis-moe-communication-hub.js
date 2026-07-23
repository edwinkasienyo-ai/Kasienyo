/** MoE Communication Hub — send to HOIs (rev551) */
(function (global) {
  function render(host) {
    if (!host) return;
    if (global.IMIS_NATIONAL_COMM_SHARED?.renderCommHub) {
      global.IMIS_NATIONAL_COMM_SHARED.renderCommHub(host, {
        portal: "moe",
        prefix: "moeComm",
        title: "MoE Communication Hub",
        subtitle: "Send messages to Principal/HOI, Principal/HOI 2, and Deputy Principal/HOI — email, SMS, dashboard, or combined channels."
      });
      return;
    }
    host.innerHTML = `<p class="small-note">Communication hub scripts failed to load. Hard-refresh the dashboard.</p>`;
  }
  global.IMIS_MOE_COMM_HUB = { render };
})(typeof window !== "undefined" ? window : globalThis);
