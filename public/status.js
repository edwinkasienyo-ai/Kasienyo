async function checkEndpoint(url, badgeId, metaId = null) {
  const badge = document.getElementById(badgeId);
  const meta = metaId ? document.getElementById(metaId) : null;
  if (!badge) return;
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) {
      badge.textContent = `Unavailable (${response.status})`;
      badge.className = "status-badge status-down";
      return;
    }
    badge.textContent = "Operational";
    badge.className = "status-badge status-up";
    if (meta && (url.includes("build-info") || url.includes("building-info"))) {
      const payload = await response.json();
      meta.textContent = `Build: ${payload?.build_stamp || "unknown"} · Server time: ${payload?.server_time || "-"}`;
    }
  } catch (error) {
    badge.textContent = "Unavailable";
    badge.className = "status-badge status-down";
    if (meta) meta.textContent = "";
  }
}

checkEndpoint("/api/health", "healthStatusBadge");
checkEndpoint("/api/build-info", "buildStatusBadge", "buildStatusMeta");
checkEndpoint("/security.txt", "securityStatusBadge");
