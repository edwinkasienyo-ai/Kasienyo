"use strict";

const { parseConfig } = require("../commsRepository");

class AndroidSmsGatewayRelayAdapter {
  constructor(providerRow) {
    this.providerRow = providerRow;
    this.config = parseConfig(providerRow);
  }

  authHeader() {
    const user = String(this.config.api_username || "").trim();
    const pass = String(this.config.api_password || "").trim();
    if (!user || !pass) return null;
    const token = Buffer.from(`${user}:${pass}`).toString("base64");
    return `Basic ${token}`;
  }

  baseUrl() {
    return String(this.config.relay_base_url || "http://127.0.0.1:8081").replace(/\/+$/, "");
  }

  async fetchRelay(path, options = {}) {
    const url = `${this.baseUrl()}${path.startsWith("/") ? path : `/${path}`}`;
    const timeoutMs = Number(this.config.timeout_ms || 15000);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const headers = { Accept: "application/json", ...(options.headers || {}) };
    const auth = this.authHeader();
    if (auth) headers.Authorization = auth;
    try {
      const res = await fetch(url, {
        method: options.method || "GET",
        headers,
        body: options.body ? JSON.stringify(options.body) : undefined,
        signal: controller.signal
      });
      const text = await res.text();
      let json = null;
      try { json = text ? JSON.parse(text) : null; } catch (_) { json = { raw: text }; }
      return { ok: res.ok, status: res.status, json, text };
    } finally {
      clearTimeout(timer);
    }
  }

  buildSendPayload(phone, body) {
    const simSlot = Number(this.config.sim_slot || 0);
    const deviceId = String(this.config.device_id || "").trim();
    const style = String(this.config.payload_style || "v1").toLowerCase();
    if (style === "legacy") {
      return {
        phoneNumbers: [phone],
        textMessage: { text: body },
        ...(deviceId ? { deviceId } : {}),
        ...(Number.isFinite(simSlot) ? { simNumber: simSlot } : {})
      };
    }
    return {
      message: body,
      phoneNumbers: [phone],
      ...(deviceId ? { deviceId } : {}),
      ...(Number.isFinite(simSlot) ? { simNumber: simSlot, simSlot } : {})
    };
  }

  async send(message) {
    const phone = String(message.recipient_phone || "").trim();
    const body = String(message.rendered_body || "").trim();
    if (!phone || !body) {
      return { success: false, error: "Missing recipient phone or message body.", event: "failed" };
    }
    const path = String(this.config.send_path || "/3rdparty/v1/messages");
    const payload = this.buildSendPayload(phone, body);
    const res = await this.fetchRelay(path, { method: "POST", body: payload, headers: { "Content-Type": "application/json" } });
    if (!res.ok) {
      const err = res.json?.message || res.json?.error || res.text || `Relay HTTP ${res.status}`;
      return { success: false, error: String(err).slice(0, 500), event: "failed", raw: res.text };
    }
    const state = String(res.json?.state || res.json?.status || "accepted").toLowerCase();
    const delivered = ["delivered", "sent", "complete", "completed"].includes(state);
    return {
      success: true,
      event: delivered ? "delivered" : "sent",
      raw: res.text,
      providerMessageId: res.json?.id || res.json?.messageId || null
    };
  }

  async checkHealth() {
    const deviceId = String(this.config.device_id || "").trim();
    const healthPaths = [
      "/health",
      String(this.config.health_path || "/api/3rdparty/v1/devices"),
      "/api/3rdparty/v1/devices",
      "/3rdparty/v1/devices"
    ];
    let relayUp = false;
    let devicesDetail = null;
    for (const path of [...new Set(healthPaths)]) {
      try {
        const res = await this.fetchRelay(path);
        if (path === "/health" && res.ok) {
          relayUp = true;
          continue;
        }
        if (res.ok) {
          relayUp = true;
          devicesDetail = res.json;
          const list = Array.isArray(res.json) ? res.json : (res.json?.devices || res.json?.items || []);
          if (deviceId && list.length) {
            const found = list.some((d) =>
              String(d?.id || d?.deviceId || d?.device_id || "").trim() === deviceId
            );
            if (found) {
              return {
                online: true,
                lastSeen: new Date().toISOString(),
                detail: { relay: "up", device: deviceId, devices: list.length },
                relayUrl: this.baseUrl()
              };
            }
          }
          if (list.length > 0) {
            return {
              online: true,
              lastSeen: new Date().toISOString(),
              detail: { relay: "up", devices: list.length },
              relayUrl: this.baseUrl()
            };
          }
        }
      } catch (_) { /* try next path */ }
    }
    if (relayUp) {
      return {
        online: true,
        lastSeen: new Date().toISOString(),
        detail: { relay: "up", note: "Relay reachable; phone may still be registering." },
        relayUrl: this.baseUrl()
      };
    }
    return {
      online: false,
      lastSeen: null,
      detail: devicesDetail || { error: "Relay unreachable" },
      relayUrl: this.baseUrl()
    };
  }

  async testConnection(testPhone, body) {
    return this.send({
      recipient_phone: testPhone,
      rendered_body: body || "IMIS Communication Center — provider test SMS."
    });
  }
}

module.exports = { AndroidSmsGatewayRelayAdapter };
