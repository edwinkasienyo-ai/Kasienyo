/** IMIS ICT Management hub (rev332). */
(function (global) {
  const factory = global.IMIS_STANDALONE_HUB_FACTORY;
  if (!factory) return;

  const hub = factory({
    moduleId: "ict-management",
    subIdPrefix: "ict",
    focusKey: "ictFocus",
    defaultFocus: "duty-devotion",
    title: "ICT Management",
    apiBase: "/api/ict",
    kpiKeys: [
      { key: "total_assets", label: "ICT assets" },
      { key: "open_tickets", label: "Open tickets" },
      { key: "resolved_tickets", label: "Resolved (30d)" },
      { key: "pending_maintenance", label: "Pending maintenance" },
      { key: "network_incidents", label: "Network incidents" },
      { key: "licenses_expiring", label: "Licenses expiring" },
      { key: "devices_assigned", label: "Devices assigned" },
      { key: "helpdesk_sla", label: "SLA met %" },
      { key: "projector_faults", label: "Projector faults" },
      { key: "lab_pcs_online", label: "Lab PCs online" }
    ],
    demoStats: {
      total_assets: 312,
      open_tickets: 8,
      resolved_tickets: 45,
      pending_maintenance: 6,
      network_incidents: 1,
      licenses_expiring: 3,
      devices_assigned: 280,
      helpdesk_sla: 92,
      projector_faults: 2,
      lab_pcs_online: 36
    },
    demoRows: {
      assets: [
        { id: 1, asset_tag: "ICT-LT-101", description: "Teacher Laptop Dell 5420", location: "Staff Room", status: "Assigned" },
        { id: 2, asset_tag: "ICT-PR-014", description: "Epson Projector EB-X06", location: "Lab 2", status: "Faulty" }
      ],
      tickets: [
        { id: 1, ticket_ref: "HD-DEMO-001", requester: "Grace Wanjiku", issue: "Projector no display", priority: "High", status: "Open" },
        { id: 2, ticket_ref: "HD-DEMO-002", requester: "ICT Office", issue: "Wi-Fi drop in Block B", priority: "Medium", status: "In Progress" }
      ],
      maintenance: [
        { id: 1, work_order: "WO-DEMO-001", asset_tag: "ICT-PR-014", task: "Replace lamp", scheduled: "2026-06-17", status: "Scheduled" }
      ]
    },
    submodules: {
      dashboard: { title: "ICT Dashboard", subtitle: "Assets, helpdesk, and infrastructure health." },
      assets: {
        title: "ICT Assets",
        subtitle: "Hardware and software asset register.",
        entity: "assets",
        columns: ["Tag", "Description", "Location", "Status"],
        fields: [
          { name: "asset_tag", label: "Asset tag" },
          { name: "description", label: "Description" },
          { name: "location", label: "Location" }
        ],
        rowHtml: (r) =>
          `<tr><td>${r.asset_tag || r.id}</td><td>${r.description || ""}</td><td>${r.location || ""}</td><td>${r.status || "Available"}</td></tr>`
      },
      tickets: {
        title: "Helpdesk Tickets",
        subtitle: "User support requests and resolution tracking.",
        entity: "tickets",
        columns: ["Ref", "Requester", "Issue", "Priority", "Status"],
        fields: [
          { name: "requester", label: "Requester" },
          { name: "issue", label: "Issue description", type: "textarea" },
          { name: "priority", label: "Priority", placeholder: "Low / Medium / High" }
        ],
        rowHtml: (r) =>
          `<tr><td>${r.ticket_ref || r.id}</td><td>${r.requester || ""}</td><td>${r.issue || ""}</td><td>${r.priority || ""}</td><td>${r.status || "Open"}</td></tr>`
      },
      maintenance: {
        title: "Maintenance",
        subtitle: "Scheduled ICT maintenance work orders.",
        entity: "maintenance",
        columns: ["Work order", "Asset", "Task", "Scheduled", "Status"],
        fields: [
          { name: "asset_tag", label: "Asset tag" },
          { name: "task", label: "Task" },
          { name: "scheduled", label: "Scheduled date", type: "date" }
        ],
        rowHtml: (r) =>
          `<tr><td>${r.work_order || r.id}</td><td>${r.asset_tag || ""}</td><td>${r.task || ""}</td><td>${r.scheduled || ""}</td><td>${r.status || "Scheduled"}</td></tr>`
      },
      reports: {
        title: "ICT Reports",
        subtitle: "Asset and helpdesk performance summary.",
        demoSummary:
          "ICT REPORT (Demo)\n\nAssets: 312 | Open tickets: 8 | Resolved (30d): 45\nSLA met: 92% | Network incidents: 1\n\nGenerated for SSD demonstration."
      },
      "device-register": { title: "Device Register", subtitle: "Hardware device inventory register." },
      "software-register": { title: "Software Register", subtitle: "Licensed software and applications." },
      "license-management": { title: "License Management", subtitle: "Software license renewals and compliance." },
      "network-monitoring": { title: "Network Monitoring", subtitle: "Network uptime and incident tracking." },
      "ict-approval": { title: "ICT Approval", subtitle: "ICT procurement and change approvals." },
      helpdesk: { title: "Helpdesk", subtitle: "User support and ticket resolution." },
      "ict-security": { title: "ICT Security", subtitle: "Endpoint security and access controls." },
      "ict-analytics": { title: "ICT Analytics", subtitle: "ICT performance and SLA analytics." },
      "duty-devotion": { title: "Teachers on Duty & Devotion", subtitle: "Daily duty teacher and devotion leader." }
    },
    customRenderers: {
      "duty-devotion": async (host) => {
        if (global.IMIS_DUTY_DEVOTION_PANEL?.renderDutyDevotionPanel) {
          await global.IMIS_DUTY_DEVOTION_PANEL.renderDutyDevotionPanel(host);
        } else if (host) {
          host.innerHTML = "<p class=\"small-note\">Teachers on Duty panel failed to load — hard-refresh the dashboard.</p>";
        }
      }
    }
  });

  global.IMIS_ICT_HUB = { renderIctHub: hub.renderHub, resolveFocus: hub.resolveFocus, SUBMODULES: hub.SUBMODULES };
})(typeof window !== "undefined" ? window : globalThis);
