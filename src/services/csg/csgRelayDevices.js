"use strict";

const { parseConfig } = require("../comms/commsRepository");

function normalizeRelayDevice(raw = {}) {
  const id = String(raw?.id || raw?.deviceId || raw?.device_id || "").trim();
  const online = ["online", "connected", "active", "ready"].includes(
    String(raw?.state || raw?.status || raw?.connectionState || "").toLowerCase()
  ) || raw?.online === true;
  return {
    device_key: id || String(raw?.name || "unknown").trim(),
    display_name: String(raw?.name || raw?.displayName || id || "Android Gateway").trim(),
    phone_number: String(raw?.phoneNumber || raw?.phone_number || raw?.phone || "").trim() || null,
    status: online ? "online" : (id ? "offline" : "unknown"),
    battery_pct: raw?.battery?.level ?? raw?.batteryLevel ?? raw?.battery_pct ?? null,
    signal_strength: raw?.signalStrength ?? raw?.signal_strength ?? raw?.signal ?? null,
    android_version: raw?.androidVersion || raw?.android_version || null,
    app_version: raw?.appVersion || raw?.app_version || null,
    model: raw?.model || raw?.deviceModel || null,
    last_seen: raw?.lastSeen || raw?.last_seen || raw?.lastOnline || null,
    sim_slot: raw?.simNumber ?? raw?.simSlot ?? raw?.sim_slot ?? null,
    raw
  };
}

async function fetchRelayDeviceList(adapter) {
  const paths = [
    String(adapter.config.health_path || "/3rdparty/v1/devices"),
    "/api/3rdparty/v1/devices",
    "/3rdparty/v1/devices"
  ];
  for (const path of [...new Set(paths)]) {
    try {
      const res = await adapter.fetchRelay(path);
      if (!res.ok) continue;
      const list = Array.isArray(res.json)
        ? res.json
        : (res.json?.devices || res.json?.items || res.json?.data || []);
      if (list.length) {
        return list.map(normalizeRelayDevice);
      }
    } catch (_) { /* try next */ }
  }
  return [];
}

module.exports = { normalizeRelayDevice, fetchRelayDeviceList };
