/**
 * IMIS sidebar reorganization (rev521) — Security & Audit merge, Access Management,
 * split registration modules, governance cleanup, group renames.
 */
(function (global) {
  const EP = global.ENTERPRISE_PARENT_MODULES;
  const SS = global.SIDEBAR_SUBMODULES;
  if (!EP || !SS) {
    console.warn("[IMIS] sidebar rev521 skipped — dashboard.js not ready");
    return;
  }

  const REMOVE_PARENTS = new Set([
    "enterprise-control",
    "enterprise-ai",
    "enterprise-cloud",
    "enterprise-registration",
    "parent-management",
    "content-management",
    "system-config",
    "management-staff-service"
  ]);

  const GROUP_PATCH = {
    Security: "Security & Audit",
    "AI Center": null,
    Attendance: "Institution Staff and Learners Attendance Data",
    "Attendance & Discipline": "Misconduct & Indiscipline Hub",
    Finance: "Finance & Procurement",
    "Registers & Reports": "Institution Asset Register & Records Hub",
    "Library · ICT · Boarding · Transport": "Institution Departments",
    "Settings & Governance": "Governance",
    HR: "Human Resource Management",
    "Users & Institution Registration": "Institution Registration"
  };

  function removeParents() {
    for (let i = EP.length - 1; i >= 0; i -= 1) {
      if (REMOVE_PARENTS.has(EP[i].id)) EP.splice(i, 1);
    }
    REMOVE_PARENTS.forEach((id) => delete SS[id]);
  }

  function patchGroups() {
    EP.forEach((item) => {
      const next = GROUP_PATCH[item.group];
      if (next === null) return;
      if (next) item.group = next;
    });
  }

  function upsertParent(id, patch, afterId) {
    let row = EP.find((p) => p.id === id);
    if (row) Object.assign(row, patch);
    else {
      row = { id, ...patch };
      const afterIdx = afterId ? EP.findIndex((p) => p.id === afterId) : -1;
      if (afterIdx >= 0) EP.splice(afterIdx + 1, 0, row);
      else EP.push(row);
    }
    return row;
  }

  function labelPatch(id, label, group) {
    const row = EP.find((p) => p.id === id);
    if (row) {
      if (label) row.label = label;
      if (group) row.group = group;
    }
  }

  removeParents();
  patchGroups();

  upsertParent("enterprise-security", { label: "Security & Audit", group: "Security & Audit" });
  upsertParent(
    "enterprise-access-management",
    { label: "Access Management", group: "Access Management" },
    "enterprise-security"
  );
  upsertParent(
    "enterprise-institution-registration",
    {
      label: "Institution Registration",
      group: "Institution Registration",
      roles: ["SUPER_SYSTEM_DEVELOPER"]
    },
    "system-recycle-bin"
  );
  upsertParent(
    "enterprise-users-registration",
    {
      label: "Users Registration",
      group: "Users Registration"
    },
    "enterprise-institution-registration"
  );

  labelPatch("misconduct-track", "Misconduct & Indiscipline Hub", "Misconduct & Indiscipline Hub");
  labelPatch("finance-fee-status", "Finance & Procurement", "Finance & Procurement");
  labelPatch("institutional-registers", "Institution Asset Register & Records Hub", "Institution Asset Register & Records Hub");
  labelPatch("reporting-centre", "Institution Reports Center", "Institution Reports Center");
  labelPatch("governance-hub", "Governance", "Governance");
  labelPatch("hr-leave", "Human Resource Management", "Human Resource Management");

  SS["enterprise-access-management"] = [
    {
      id: "access-users-institution",
      label: "Institution Users Directory",
      targetModule: "system-users-directory",
      options: { usersScope: "institution" }
    },
    {
      id: "access-users-enterprise",
      label: "Enterprise Users Directory",
      targetModule: "system-users-directory",
      options: { usersScope: "enterprise" },
      roles: ["SUPER_SYSTEM_DEVELOPER"]
    },
    {
      id: "access-auth-institution",
      label: "Institution Authentication & Permissions",
      targetModule: "system-access-control",
      options: { accessFocus: "institution" }
    },
    {
      id: "access-auth-enterprise",
      label: "Enterprise Authentication & Permissions",
      targetModule: "system-access-control",
      options: { accessFocus: "enterprise" },
      roles: ["SUPER_SYSTEM_DEVELOPER"]
    },
    {
      id: "access-credentials-institution",
      label: "Institution Username Reset",
      targetModule: "system-credentials-reset",
      options: { credentialsScope: "institution" }
    },
    {
      id: "access-credentials-enterprise",
      label: "Enterprise Username Reset",
      targetModule: "system-credentials-reset",
      options: { credentialsScope: "enterprise" },
      roles: ["SUPER_SYSTEM_DEVELOPER"]
    },
    {
      id: "access-audit-institution",
      label: "Institution Logs Audit and Account Reset",
      targetModule: "system-audit",
      options: { securityFocus: "logs-audit", usersScope: "institution" }
    },
    {
      id: "access-audit-enterprise",
      label: "Enterprise Logs Audit and Account Reset",
      targetModule: "system-audit",
      options: { securityFocus: "logs-audit", usersScope: "enterprise" },
      roles: ["SUPER_SYSTEM_DEVELOPER"]
    },
    {
      id: "access-requests-enterprise",
      label: "Enterprise Requests",
      targetModule: "control-requests",
      options: { requestsScope: "enterprise" },
      roles: ["SUPER_SYSTEM_DEVELOPER"]
    }
  ];

  SS["enterprise-security"] = [
    { id: "sec-dashboard", label: "Security Dashboard", targetModule: "enterprise-security", options: { securityFocus: "dashboard" }, roles: ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"] },
    { id: "sec-threat-engine", label: "Threat Engine", targetModule: "enterprise-security", options: { securityFocus: "threat-engine" }, roles: ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"] },
    { id: "sec-intrusion", label: "Intrusion Shield", targetModule: "enterprise-security", options: { securityFocus: "intrusion-shield" }, roles: ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"] },
    { id: "sec-lockdown", label: "Lockdown Control", targetModule: "enterprise-security", options: { securityFocus: "lockdown-control" }, roles: ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"] },
    { id: "sec-session", label: "Session Guardian", targetModule: "enterprise-security", options: { securityFocus: "session-guardian" }, roles: ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"] },
    { id: "sec-audit", label: "Audit Ledger", targetModule: "enterprise-security", options: { securityFocus: "audit-ledger" }, roles: ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"] },
    { id: "sec-compliance", label: "Compliance Engine", targetModule: "enterprise-security", options: { securityFocus: "compliance-engine" }, roles: ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"] },
    { id: "sec-backup", label: "Backup Vault", targetModule: "enterprise-security", options: { securityFocus: "backup-vault" }, roles: ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"] }
  ];

  SS["enterprise-institution-registration"] = [
    {
      id: "reg-institution",
      label: "Institution Registration",
      targetModule: "system-register",
      options: { registrationFocus: "institution" },
      roles: ["SUPER_SYSTEM_DEVELOPER"]
    },
    {
      id: "reg-institution-registry",
      label: "Institution Registry",
      targetModule: "system-registry",
      options: { registryScope: "institutions" },
      roles: ["SUPER_SYSTEM_DEVELOPER"]
    },
    {
      id: "reg-upgrade",
      label: "Institution Upgrade",
      targetModule: "system-institution-edit",
      roles: ["SUPER_SYSTEM_DEVELOPER"]
    },
    {
      id: "reg-uploads",
      label: "Institution Uploads",
      targetModule: "system-institution-uploads",
      roles: ["SUPER_SYSTEM_DEVELOPER"]
    },
    {
      id: "reg-approval",
      label: "Uploads & Approval Workflow",
      targetModule: "enterprise-registration",
      options: { registrationFocus: "approval-workflow" },
      roles: ["SUPER_SYSTEM_DEVELOPER"]
    }
  ];

  SS["enterprise-users-registration"] = [
    {
      id: "reg-developers",
      label: "SSD Registration",
      targetModule: "system-register",
      options: { registrationFocus: "developers" },
      roles: ["SUPER_SYSTEM_DEVELOPER"]
    },
    {
      id: "reg-moe-tsc",
      label: "MoE & TSC Users Registration",
      targetModule: "system-register",
      options: { registrationFocus: "moe-tsc" },
      roles: ["SUPER_SYSTEM_DEVELOPER"]
    },
    {
      id: "reg-hoi-admin",
      label: "Institution Administrators Registration",
      targetModule: "system-register",
      options: { registrationFocus: "hoi-admin" },
      roles: ["SUPER_SYSTEM_DEVELOPER", "HEAD_OF_INSTITUTION", "HEAD_OF_INSTITUTION_2"]
    },
    {
      id: "reg-user",
      label: "Users Registration",
      targetModule: "system-register",
      options: { registrationFocus: "user" }
    },
    {
      id: "reg-registry",
      label: "Institution User Registry",
      targetModule: "system-registry",
      options: { registryScope: "institution" }
    },
    {
      id: "reg-profile-teacher",
      label: "Teacher Bio Data",
      targetModule: "management-staff-service",
      options: { staffCategory: "management-teachers", staffView: "biodata", sidebarId: "reg-profile-teacher" }
    },
    {
      id: "reg-profile-support",
      label: "Support Staff Bio Data",
      targetModule: "management-staff-service",
      options: { staffCategory: "management-non-teaching", staffView: "biodata", sidebarId: "reg-profile-support" }
    },
    {
      id: "reg-profile-tp",
      label: "TP / VL Bio Data",
      targetModule: "management-staff-service",
      options: { staffCategory: "management-teachers", presetCategory: "TP/PTC/VL", staffView: "biodata", sidebarId: "reg-profile-tp" }
    },
    {
      id: "reg-profile-bom",
      label: "BoM Bio Data",
      targetModule: "management-staff-service",
      options: { staffCategory: "management-bom", staffView: "biodata", sidebarId: "reg-profile-bom" }
    },
    {
      id: "reg-profile-pa",
      label: "PA Bio Data",
      targetModule: "management-staff-service",
      options: { staffCategory: "management-pa", staffView: "biodata", sidebarId: "reg-profile-pa" }
    },
    {
      id: "reg-profile-sponsors",
      label: "Sponsors Bio Data",
      targetModule: "management-staff-service",
      options: { staffCategory: "management-sponsors", staffView: "biodata", sidebarId: "reg-profile-sponsors" }
    },
    {
      id: "reg-profile-sp",
      label: "Service Providers Bio Data",
      targetModule: "management-staff-service",
      options: { staffCategory: "management-service-providers", staffView: "biodata", sidebarId: "reg-profile-sp" }
    },
    {
      id: "reg-registry-enterprise",
      label: "Enterprise Users Registry",
      targetModule: "system-registry",
      options: { registryScope: "enterprise" },
      roles: ["SUPER_SYSTEM_DEVELOPER"]
    }
  ];

  SS["misconduct-track"] = [
    {
      id: "misconduct-entry",
      label: "Misconduct & Indiscipline Entry",
      targetModule: "misconduct-track",
      options: { tab: "register" }
    },
    {
      id: "misconduct-database",
      label: "Misconduct & Indiscipline Database",
      targetModule: "misconduct-track",
      options: { tab: "database" }
    },
    {
      id: "misconduct-catalogue",
      label: "Offence Catalogue",
      targetModule: "misconduct-track",
      options: { tab: "catalogue" }
    },
    {
      id: "misconduct-stats",
      label: "Discipline Statistics",
      targetModule: "misconduct-track",
      options: { tab: "stats" }
    }
  ];

  SS["governance-hub"] = [
    { id: "gov-laws-docs", label: "Laws & Policies", targetModule: "laws" },
    { id: "gov-circulars", label: "Circulars", targetModule: "content-management", options: { contentFocus: "circulars" } },
    { id: "gov-rules", label: "Institution Rules and Regulations", targetModule: "content-management", options: { contentFocus: "rules" } },
    { id: "gov-uploads", label: "Institution Uploads", targetModule: "system-institution-uploads", roles: ["SUPER_SYSTEM_DEVELOPER"] },
    { id: "gov-templates", label: "Institution Templates", targetModule: "institution-templates" }
  ];

  delete SS["content-management"];
  SS["system-config"] = [
    { id: "sys-config-main", label: "System Configuration", targetModule: "system-config", options: { controlOrigin: true } },
    { id: "sys-config-diagnostics", label: "Diagnostics", targetModule: "system-config", options: { configFocus: "diagnostics" } }
  ];

  const commSubs = Array.isArray(SS["communication-announcements"]) ? SS["communication-announcements"].slice() : [];
  const parentMgmt = [
    { id: "parent-communication", label: "Parent Communication", targetModule: "parent-management", options: { parentFocus: "communication" } },
    { id: "parent-meetings", label: "Parent Meetings", targetModule: "parent-management", options: { parentFocus: "meetings" } },
    { id: "parent-engagement", label: "Parent Engagement", targetModule: "parent-management", options: { parentFocus: "engagement" } }
  ];
  const commIds = new Set(commSubs.map((s) => s.id));
  parentMgmt.forEach((s) => {
    if (!commIds.has(s.id)) commSubs.push(s);
  });
  SS["communication-announcements"] = commSubs;

  if (global.INSTITUTION_NAV_PARENT_IDS instanceof Set) {
    global.INSTITUTION_NAV_PARENT_IDS.delete("parent-management");
    global.INSTITUTION_NAV_PARENT_IDS.delete("enterprise-registration");
    global.INSTITUTION_NAV_PARENT_IDS.delete("content-management");
    global.INSTITUTION_NAV_PARENT_IDS.add("enterprise-access-management");
    global.INSTITUTION_NAV_PARENT_IDS.add("enterprise-institution-registration");
    global.INSTITUTION_NAV_PARENT_IDS.add("enterprise-users-registration");
  }

  global.SIDEBAR_SUBMODULES = SS;
  global.ENTERPRISE_PARENT_MODULES = EP;
  global.IMIS_SECURITY_AUDIT_CATALOG = (SS["enterprise-security"] || []).map((s) => ({
    id: s.id,
    label: s.label,
    targetModule: s.targetModule,
    options: s.options || {},
    roles: s.roles || []
  }));
  global.IMIS_ACCESS_MANAGEMENT_CATALOG = (SS["enterprise-access-management"] || []).map((s) => ({
    id: s.id,
    label: s.label,
    targetModule: s.targetModule,
    options: s.options || {},
    roles: s.roles || []
  }));
  console.info("[IMIS] sidebar rev521 applied");
})(typeof window !== "undefined" ? window : globalThis);
