"use strict";

const { relayConfigFromEnv, parseJson, getProviderByKey, listDevices } = require("./csgRepository");
const { getProviderInstance } = require("./providerRegistry");
const { fetchRelayDeviceList } = require("./csgRelayDevices");
const { AndroidSmsGatewayRelayAdapter } = require("../comms/adapters/androidSmsGatewayRelayAdapter");

function buildRelayAdapter(config = {}) {
  const cfg = { ...relayConfigFromEnv(), ...config };
  return new AndroidSmsGatewayRelayAdapter({
    provider_type: "android_sms_gateway_relay",
    config_json: JSON.stringify(cfg)
  });
}

async function upsertDeviceFromRelay(query, device, providerId) {
  const deviceKey = String(device.device_key || "").trim();
  if (!deviceKey) return null;
  const existing = await query(
    "SELECT id FROM csg_gateway_devices WHERE device_key = ? LIMIT 1",
    [deviceKey]
  );
  const status = device.status || "unknown";
  const heartbeat = device.last_seen ? new Date(device.last_seen) : new Date();
  if (existing?.length) {
    await query(
      `UPDATE csg_gateway_devices SET
        display_name = COALESCE(?, display_name),
        phone_number = COALESCE(?, phone_number),
        provider_id = COALESCE(?, provider_id),
        status = ?,
        battery_pct = ?,
        signal_strength = ?,
        android_version = COALESCE(?, android_version),
        app_version = COALESCE(?, app_version),
        model = COALESCE(?, model),
        sim_slot = COALESCE(?, sim_slot),
        last_heartbeat_at = ?,
        updated_at = NOW()
       WHERE id = ?`,
      [
        device.display_name || null,
        device.phone_number || relayConfigFromEnv().phone_number,
        providerId,
        status,
        device.battery_pct ?? null,
        device.signal_strength ?? null,
        device.android_version || null,
        device.app_version || null,
        device.model || null,
        device.sim_slot ?? null,
        heartbeat,
        existing[0].id
      ]
    );
    return existing[0].id;
  }
  const cfg = relayConfigFromEnv();
  const result = await query(
    `INSERT INTO csg_gateway_devices
      (device_key, display_name, phone_number, provider_id, sim_slot, daily_limit, priority, status,
       battery_pct, signal_strength, android_version, app_version, model, last_heartbeat_at, registered_at, config_json)
     VALUES (?, ?, ?, ?, ?, ?, 50, ?, ?, ?, ?, ?, ?, ?, NOW(), ?)`,
    [
      deviceKey,
      device.display_name || "Android Gateway",
      device.phone_number || cfg.phone_number,
      providerId,
      device.sim_slot ?? cfg.sim_slot,
      cfg.daily_limit || 500,
      status,
      device.battery_pct ?? null,
      device.signal_strength ?? null,
      device.android_version || null,
      device.app_version || null,
      device.model || null,
      heartbeat,
      JSON.stringify(cfg)
    ]
  );
  return result?.insertId || null;
}

async function syncCommsProviderStatus(query, online, lastSeen) {
  const rows = await query(
    `SELECT id, institution_id FROM comms_providers
     WHERE provider_type = 'android_sms_gateway_relay' AND is_enabled = 1`
  ).catch(() => []);
  for (const row of rows || []) {
    // eslint-disable-next-line no-await-in-loop
    await query(
      "UPDATE comms_providers SET status = ?, last_seen_at = ?, updated_at = NOW() WHERE id = ?",
      [online ? "online" : "offline", lastSeen || new Date(), row.id]
    ).catch(() => {});
  }
  return (rows || []).length;
}

async function syncDevicesFromRelay(query) {
  const provider = await getProviderByKey(query, "imis-central-sms-gateway");
  const providerId = provider?.id || null;
  const cfg = provider ? parseJson(provider.config_json, relayConfigFromEnv()) : relayConfigFromEnv();
  const adapter = buildRelayAdapter(cfg);
  const health = await adapter.checkHealth().catch(() => ({ online: false }));
  let relayDevices = await fetchRelayDeviceList(adapter);

  const configuredId = String(cfg.device_id || process.env.COMMS_SMS_DEVICE_ID || "").trim();
  if (!relayDevices.length && health.online) {
    relayDevices = [{
      device_key: configuredId || "primary-relay",
      display_name: "Primary Android Gateway",
      phone_number: cfg.phone_number,
      status: "online",
      last_seen: health.lastSeen || new Date().toISOString()
    }];
  }

  const synced = [];
  for (const d of relayDevices) {
    // eslint-disable-next-line no-await-in-loop
    const id = await upsertDeviceFromRelay(query, d, providerId);
    if (id) synced.push({ id, device_key: d.device_key, status: d.status });
  }

  if (!relayDevices.length && configuredId) {
    const id = await upsertDeviceFromRelay(query, {
      device_key: configuredId,
      display_name: "Primary Android Gateway",
      phone_number: cfg.phone_number,
      status: health.online ? "online" : "offline",
      last_seen: health.lastSeen
    }, providerId);
    if (id) synced.push({ id, device_key: configuredId, status: health.online ? "online" : "offline" });
  }

  const anyOnline = relayDevices.some((d) => d.status === "online") || Boolean(health.online);
  const commsUpdated = await syncCommsProviderStatus(query, anyOnline, health.lastSeen || new Date());

  return {
    relay_online: Boolean(health.online),
    devices_found: relayDevices.length,
    devices_synced: synced.length,
    comms_providers_updated: commsUpdated,
    synced,
    health_detail: health.detail || null
  };
}

async function runDeviceSyncTick(query) {
  try {
    const { ensureReady } = require("./csgService");
    await ensureReady(query);
    return await syncDevicesFromRelay(query);
  } catch (err) {
    console.warn("[csg_device_sync]", err.message || err);
    return { error: err.message };
  }
}

let syncTimer = null;

function startCsgDeviceSync(query, intervalMs = 30000) {
  if (syncTimer) return;
  const ms = Math.max(15000, Number(process.env.CSG_DEVICE_SYNC_MS || intervalMs || 30000));
  syncTimer = setInterval(() => {
    void runDeviceSyncTick(query);
  }, ms);
  void runDeviceSyncTick(query);
  console.log(`[csg_device_sync] started (interval ${ms}ms)`);
}

function stopCsgDeviceSync() {
  if (syncTimer) clearInterval(syncTimer);
  syncTimer = null;
}

module.exports = {
  syncDevicesFromRelay,
  runDeviceSyncTick,
  startCsgDeviceSync,
  stopCsgDeviceSync,
  buildRelayAdapter
};
