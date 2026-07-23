"use strict";

const { listDevices, getCapacityToday, parseJson } = require("./csgRepository");

async function getCapacityDashboard(query, institutionId = null) {
  const devices = await listDevices(query, institutionId);
  const today = new Date().toISOString().slice(0, 10);
  const rows = [];
  for (const d of devices) {
    // eslint-disable-next-line no-await-in-loop
    const cap = await getCapacityToday(query, d.id);
    const sent = Number(cap?.sent_count || 0);
    const failed = Number(cap?.failed_count || 0);
    const limit = Number(d.daily_limit || 0);
    rows.push({
      device_id: d.id,
      device_key: d.device_key,
      display_name: d.display_name,
      phone_number: d.phone_number,
      status: d.status,
      daily_limit: limit,
      sent_today: sent,
      failed_today: failed,
      remaining_today: limit > 0 ? Math.max(0, limit - sent) : null,
      utilization_pct: limit > 0 ? Math.round((sent / limit) * 100) : null,
      last_heartbeat_at: d.last_heartbeat_at
    });
  }
  return rows;
}

async function getCapacityForecast(query, {
  institutionCount = 1600,
  avgSmsPerSchoolPerDay = 5,
  growthPct = 0
} = {}) {
  const devices = await listDevices(query);
  const totalDailyLimit = devices.reduce((sum, d) => {
    if (d.status === "disabled") return sum;
    return sum + Number(d.daily_limit || 0);
  }, 0);
  const projectedDailyVolume = Math.ceil(
    institutionCount * avgSmsPerSchoolPerDay * (1 + growthPct / 100)
  );
  const daysToSaturation = totalDailyLimit > 0
    ? Math.floor(totalDailyLimit / Math.max(1, projectedDailyVolume))
    : null;
  const headroom = totalDailyLimit - projectedDailyVolume;
  return {
    institution_count: institutionCount,
    avg_sms_per_school_per_day: avgSmsPerSchoolPerDay,
    growth_pct: growthPct,
    gateway_device_count: devices.filter((d) => d.status !== "disabled").length,
    total_daily_gateway_capacity: totalDailyLimit,
    projected_daily_volume: projectedDailyVolume,
    headroom_messages_per_day: headroom,
    days_to_saturation_at_current_growth: daysToSaturation,
    capacity_warning: headroom < 0
      ? "Projected volume exceeds gateway daily capacity — add devices or register bulk SMS provider."
      : daysToSaturation != null && daysToSaturation < 30
        ? "Gateway capacity may saturate within 30 days at current growth — plan bulk provider migration."
        : null,
    recommendation: projectedDailyVolume > totalDailyLimit
      ? "Register Africa's Talking or Safaricom bulk sender for OTP/critical traffic; retain Android gateway for non-urgent notices."
      : "Current gateway capacity is sufficient for projected load."
  };
}

module.exports = {
  getCapacityDashboard,
  getCapacityForecast
};
