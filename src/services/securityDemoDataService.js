"use strict";

function isoHoursAgo(hours = 0) {
  return new Date(Date.now() - Number(hours) * 3600000).toISOString();
}

function getDemoThreats() {
  return [
    {
      id: "DEMO-T001",
      title: "Brute-force login burst — 192.168.44.12",
      type: "AUTH_BRUTE_FORCE",
      status: "OPEN",
      severity: "HIGH",
      detected_at: isoHoursAgo(2)
    },
    {
      id: "DEMO-T002",
      title: "Suspicious API scan on /api/admission",
      type: "RECON_SCAN",
      status: "OPEN",
      severity: "MEDIUM",
      detected_at: isoHoursAgo(5)
    },
    {
      id: "DEMO-T003",
      title: "OTP replay attempt blocked (Developer portal)",
      type: "OTP_REPLAY",
      status: "OPEN",
      severity: "HIGH",
      detected_at: isoHoursAgo(8)
    },
    {
      id: "DEMO-T004",
      title: "Geo-anomaly: login from new country",
      type: "GEO_ANOMALY",
      status: "INVESTIGATING",
      severity: "LOW",
      detected_at: isoHoursAgo(12)
    }
  ];
}

function getDemoForensicsTimeline() {
  return [
    {
      id: 1001,
      action: "SECURITY_READ_ONLY_ON",
      actor_role: "SUPER_SYSTEM_DEVELOPER",
      ip_address: "10.0.0.5",
      created_at: isoHoursAgo(1)
    },
    {
      id: 1002,
      action: "MFA_ENFORCE_CONFIG",
      actor_role: "SYSTEM_DEVELOPER",
      ip_address: "10.0.0.8",
      created_at: isoHoursAgo(3)
    },
    {
      id: 1003,
      action: "SECURITY_RUN_BACKUP",
      actor_role: "SUPER_SYSTEM_DEVELOPER",
      ip_address: "10.0.0.5",
      created_at: isoHoursAgo(6)
    },
    {
      id: 1004,
      action: "DEVICE_TRUST_APPROVE",
      actor_role: "ADMIN",
      ip_address: "192.168.1.20",
      created_at: isoHoursAgo(10)
    },
    {
      id: 1005,
      action: "SECURITY_FREEZE_ON",
      actor_role: "SUPER_SYSTEM_DEVELOPER",
      ip_address: "10.0.0.5",
      created_at: isoHoursAgo(24)
    },
    {
      id: 1006,
      action: "SECURITY_FREEZE_OFF",
      actor_role: "SUPER_SYSTEM_DEVELOPER",
      ip_address: "10.0.0.5",
      created_at: isoHoursAgo(23)
    }
  ];
}

function getDemoIncidents() {
  return [
    {
      id: 9001,
      incident_code: "INC-DEMO-001",
      incident_type: "AUTH_BRUTE_FORCE",
      severity: "HIGH",
      status: "OPEN",
      title: "Repeated failed OTP on Developer portal",
      description: "Demo incident — 12 failed OTP attempts in 5 minutes from single IP.",
      affected_module: "login",
      detected_at: isoHoursAgo(2),
      resolved_at: null
    },
    {
      id: 9002,
      incident_code: "INC-DEMO-002",
      incident_type: "INTRUSION_SQL_PROBE",
      severity: "CRITICAL",
      status: "IN_PROGRESS",
      title: "SQL injection probe on admission API",
      description: "Demo incident — WAF blocked suspicious query string patterns.",
      affected_module: "admission",
      detected_at: isoHoursAgo(6),
      resolved_at: null
    },
    {
      id: 9003,
      incident_code: "INC-DEMO-003",
      incident_type: "THREAT_MALWARE_UPLOAD",
      severity: "MEDIUM",
      status: "OPEN",
      title: "Blocked executable upload in institution uploads",
      description: "Demo incident — file type validation rejected .exe masquerading as PDF.",
      affected_module: "system-institution-uploads",
      detected_at: isoHoursAgo(9),
      resolved_at: null
    },
    {
      id: 9004,
      incident_code: "INC-DEMO-004",
      incident_type: "PRIVILEGE_ESCALATION",
      severity: "HIGH",
      status: "RESOLVED",
      title: "Module access override attempt logged",
      description: "Demo incident — resolved after permission sync and audit review.",
      affected_module: "system-access-control",
      detected_at: isoHoursAgo(48),
      resolved_at: isoHoursAgo(46)
    }
  ];
}

function getDemoSocMetrics() {
  return {
    open_threats: 3,
    open_incidents: 2,
    failed_logins_24h: 14,
    emergency_flags_on: 0
  };
}

function getDemoEmergencyDashboardExtras() {
  const completedAt = isoHoursAgo(4);
  return {
    open_threats: 3,
    threats: getDemoThreats().slice(0, 5),
    backup: {
      last_backup: { completed_at: completedAt, started_at: isoHoursAgo(4.1), status: "completed" },
      worm_status: { checksum_algorithm: "sha256", last_verified: completedAt },
      cloud_sync_status: { configured: true, last_sync: isoHoursAgo(3) },
      tiers: {
        hourly: { last_run: { completed_at: isoHoursAgo(1) } },
        daily: { last_run: { completed_at: completedAt } },
        weekly: { last_run: { completed_at: isoHoursAgo(72) } }
      }
    },
    trusted_devices: [
      { id: 1, label: "SSD Workstation — Chrome", last_seen: isoHoursAgo(0.2) },
      { id: 2, label: "Ops Laptop — Edge", last_seen: isoHoursAgo(5) }
    ]
  };
}

function getDemoSelfHealingDashboard() {
  const scannedAt = isoHoursAgo(0.01);
  return {
    last_scan: {
      scanned_at: scannedAt,
      api: {
        status: "healthy",
        checks: [
          { path: "/api/health", ok: true, note: "Health endpoint registered." },
          { path: "redis", ok: true, note: "Redis connected or memory fallback active." },
          { path: "cache", ok: true, note: "Cache entries: 42" }
        ],
        failed_count: 0
      },
      database: { status: "healthy", latency_ms: 11, message: "Database connection OK." },
      modules: {
        status: "healthy",
        summary: { total: 52, healthy: 50, degraded: 2, error: 0 },
        error_modules: [],
        modules: []
      },
      open_errors: []
    },
    detected_errors: [
      {
        source: "module",
        severity: "medium",
        module_key: "finance-fee-status",
        message: "Stale capitation cache (demo)",
        at: isoHoursAgo(1)
      }
    ],
    repair_history: [
      { at: isoHoursAgo(2), action: "cache_rebuild", success: true },
      { at: isoHoursAgo(6), action: "permission_sync", success: true },
      { at: isoHoursAgo(12), action: "connection_retry", success: true }
    ],
    recovery_log: [
      { at: isoHoursAgo(2), action: "cache_rebuild", success: true },
      { at: isoHoursAgo(6), action: "permission_sync", success: true }
    ],
    rules: [
      { id: "db_unreachable", trigger: "database.status=error", action: "connection_retry", auto: true },
      { id: "module_error", trigger: "module.status=error", action: "cache_rebuild", auto: false },
      { id: "permission_drift", trigger: "403 module access spike", action: "permission_sync", auto: false },
      { id: "queue_backlog", trigger: "sms queue depth high", action: "queue_recovery", auto: false }
    ],
    scan_interval_ms: 30000,
    demo_mode: true
  };
}

function withDemoThreats(threats) {
  if (Array.isArray(threats) && threats.length) {
    return { threats, demo_mode: false };
  }
  return { threats: getDemoThreats(), demo_mode: true };
}

function withDemoTimeline(rows) {
  if (Array.isArray(rows) && rows.length) {
    return { timeline: rows, demo_mode: false };
  }
  return { timeline: getDemoForensicsTimeline(), demo_mode: true };
}

function withDemoIncidents(rows) {
  if (Array.isArray(rows) && rows.length) {
    return rows;
  }
  return getDemoIncidents();
}

module.exports = {
  getDemoThreats,
  getDemoForensicsTimeline,
  getDemoIncidents,
  getDemoSocMetrics,
  getDemoEmergencyDashboardExtras,
  getDemoSelfHealingDashboard,
  withDemoThreats,
  withDemoTimeline,
  withDemoIncidents
};
