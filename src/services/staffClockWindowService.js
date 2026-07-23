/**
 * Clock-in/out window evaluation for Staff Attendance & Workforce Management.
 */
function parseTimeToMinutes(timeStr) {
  if (!timeStr) return null;
  const raw = String(timeStr).trim();
  const m = raw.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]) + (Number(m[3] || 0) / 60);
}

function defaultSchedule(category = "Teacher") {
  if (/support/i.test(category)) {
    return { category: "Support Staff", time_in: "07:00", time_in_grace_minutes: 10, time_out: "15:30", time_out_grace_minutes: 5 };
  }
  return { category: category || "Teacher", time_in: "07:30", time_in_grace_minutes: 15, time_out: "16:00", time_out_grace_minutes: 5 };
}

function nowMinutes(now = new Date()) {
  return now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60 + now.getMilliseconds() / 60000;
}

function formatEventTimeWithMs(date = new Date()) {
  const h = String(date.getHours()).padStart(2, "0");
  const m = String(date.getMinutes()).padStart(2, "0");
  const s = String(date.getSeconds()).padStart(2, "0");
  const ms = String(date.getMilliseconds()).padStart(3, "0");
  return `${h}:${m}:${s}.${ms}`;
}

function formatClockDisplayWithMs(date = new Date()) {
  const h24 = date.getHours();
  const m = String(date.getMinutes()).padStart(2, "0");
  const s = String(date.getSeconds()).padStart(2, "0");
  const ms = String(date.getMilliseconds()).padStart(3, "0");
  const ampm = h24 >= 12 ? "pm" : "am";
  const h12 = h24 % 12 || 12;
  return `${h12}:${m}:${s}.${ms}${ampm}`;
}

async function getActiveClockSchedule(query, institutionId, category, dateStr) {
  if (!institutionId) return defaultSchedule(category);
  const rows = await query(
    `SELECT * FROM imis_swf_clock_schedules
     WHERE institution_id = ? AND category = ? AND effective_date <= ? AND deleted_at IS NULL
     ORDER BY effective_date DESC, id DESC LIMIT 1`,
    [institutionId, category, dateStr]
  ).catch(() => []);
  return rows[0] || defaultSchedule(category);
}

async function hasApprovedLateClockIn(query, institutionId, staffId, dateStr) {
  if (!institutionId || !staffId) return false;
  const rows = await query(
    `SELECT id FROM imis_swf_corrections
     WHERE institution_id = ? AND staff_id = ? AND attendance_date = ? AND status = 'Approved'
       AND field_changed IN ('clock_in_time', 'late_clock_in_allow') AND deleted_at IS NULL
     LIMIT 1`,
    [institutionId, staffId, dateStr]
  ).catch(() => []);
  return Boolean(rows[0]);
}

async function getTodayClockState(query, institutionId, staffId, dateStr) {
  if (!institutionId || !staffId) {
    return { has_clock_in: false, has_clock_out: false, clock_in_time: null, clock_out_time: null };
  }
  const events = await query(
    `SELECT event_type, event_time, event_at FROM imis_swf_clock_events
     WHERE institution_id = ? AND staff_id = ? AND event_date = ?
     ORDER BY event_at ASC`,
    [institutionId, staffId, dateStr]
  ).catch(() => []);
  const clockIn = events.find((e) => e.event_type === "clock_in");
  const clockOut = [...events].reverse().find((e) => e.event_type === "clock_out");
  return {
    has_clock_in: Boolean(clockIn),
    has_clock_out: Boolean(clockOut),
    clock_in_time: clockIn?.event_time || null,
    clock_out_time: clockOut?.event_time || null
  };
}

function evaluateClockWindow(schedule, now, eventType, options = {}) {
  const { hasLateOverride = false, hasClockIn = false, hasClockOut = false } = options;
  const mins = nowMinutes(now);
  const timeIn = parseTimeToMinutes(schedule?.time_in) ?? 450;
  const timeOut = parseTimeToMinutes(schedule?.time_out) ?? 960;
  const inGrace = Number(schedule?.time_in_grace_minutes ?? 15);
  const normalized = String(eventType || "").includes("out") ? "clock_out" : "clock_in";

  if (normalized === "clock_in") {
    if (hasClockIn && !hasClockOut) {
      return { allowed: false, reason: "Already clocked in for today.", event_type: normalized };
    }
    if (hasClockOut) {
      return { allowed: false, reason: "Today's attendance session is already complete.", event_type: normalized };
    }
    if (mins < timeIn) {
      return { allowed: false, reason: `Clock-in opens at ${schedule?.time_in || "07:30"}.`, event_type: normalized, opens_at: schedule?.time_in };
    }
    if (mins > timeIn + inGrace && !hasLateOverride) {
      return {
        allowed: false,
        reason: "You are late. Principal/HOI must approve an attendance correction before you can clock in.",
        event_type: normalized,
        late: true,
        requires_hoi_override: true
      };
    }
    return { allowed: true, event_type: normalized, late: mins > timeIn + inGrace };
  }

  if (!hasClockIn) {
    return { allowed: false, reason: "Clock in first before checkout.", event_type: normalized };
  }
  if (hasClockOut) {
    return { allowed: false, reason: "Already clocked out for today.", event_type: normalized };
  }
  if (mins < timeOut) {
    return {
      allowed: false,
      reason: `Clock-out opens at ${schedule?.time_out || "16:00"}. Early checkout is not permitted.`,
      event_type: normalized,
      opens_at: schedule?.time_out
    };
  }
  return { allowed: true, event_type: normalized };
}

async function resolveClockWindowStatus(query, institutionId, { category, staffId, dateStr, now = new Date() } = {}) {
  const date = dateStr || now.toISOString().slice(0, 10);
  const schedule = await getActiveClockSchedule(query, institutionId, category, date);
  const lateOverride = await hasApprovedLateClockIn(query, institutionId, staffId, date);
  const state = await getTodayClockState(query, institutionId, staffId, date);
  const clockInEval = evaluateClockWindow(schedule, now, "clock_in", {
    hasLateOverride: lateOverride,
    hasClockIn: state.has_clock_in,
    hasClockOut: state.has_clock_out
  });
  const clockOutEval = evaluateClockWindow(schedule, now, "clock_out", {
    hasClockIn: state.has_clock_in,
    hasClockOut: state.has_clock_out
  });
  return {
    date,
    schedule: {
      category: schedule.category || category,
      time_in: schedule.time_in,
      time_in_grace_minutes: schedule.time_in_grace_minutes,
      time_out: schedule.time_out,
      time_out_grace_minutes: schedule.time_out_grace_minutes
    },
    late_override_approved: lateOverride,
    ...state,
    clock_in_allowed: clockInEval.allowed,
    clock_in_reason: clockInEval.allowed ? "" : clockInEval.reason,
    clock_out_allowed: clockOutEval.allowed,
    clock_out_reason: clockOutEval.allowed ? "" : clockOutEval.reason,
    server_time: formatEventTimeWithMs(now),
    server_time_display: formatClockDisplayWithMs(now)
  };
}

module.exports = {
  parseTimeToMinutes,
  defaultSchedule,
  formatEventTimeWithMs,
  formatClockDisplayWithMs,
  getActiveClockSchedule,
  hasApprovedLateClockIn,
  getTodayClockState,
  evaluateClockWindow,
  resolveClockWindowStatus
};
