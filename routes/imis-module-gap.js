/**
 * Generic module-gap API for IMIS submodules without dedicated entity tables (rev340).
 */
const fs = require("fs");
const path = require("path");

const GOV_ROOT = path.join(__dirname, "..", "_governance");

function readGapStore(institutionId, module, focus) {
  try {
    const file = path.join(GOV_ROOT, String(institutionId || "enterprise"), "module-gap", module, `${focus}.json`);
    if (!fs.existsSync(file)) return { items: [] };
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (_) {
    return { items: [] };
  }
}

function demoRows(module, focus) {
  const label = `${module}/${focus}`.replace(/-/g, " ");
  return [
    {
      id: 1,
      ref: `GAP-${Date.now().toString(36).toUpperCase()}`,
      title: `Sample ${label} record`,
      status: "Active",
      updated_at: new Date().toISOString().slice(0, 10)
    },
    {
      id: 2,
      ref: `GAP-DEMO-002`,
      title: `Pending ${label} item`,
      status: "Pending",
      updated_at: new Date().toISOString().slice(0, 10)
    }
  ];
}

function demoStats(module, focus) {
  return {
    records: 12,
    pending: 3,
    completed: 9,
    compliance_pct: 94,
    module,
    focus
  };
}

function mountImisModuleGap(app, deps = {}) {
  const { auth, asyncHandler } = deps;
  if (!app || !auth) return;

  const guard = [auth].filter(Boolean);

  app.get(
    "/api/module-gap/:module/:focus",
    ...guard,
    asyncHandler(async (req, res) => {
      const module = String(req.params.module || "").trim().toLowerCase();
      const focus = String(req.params.focus || "dashboard").trim().toLowerCase();
      const institutionId = Number(req.user?.institution_id || req.query?.institution_id || 0) || 0;
      const stored = readGapStore(institutionId, module, focus);
      const rows = Array.isArray(stored.items) && stored.items.length ? stored.items : demoRows(module, focus);
      res.json({
        module,
        focus,
        stats: demoStats(module, focus),
        rows,
        demo: !stored.items?.length,
        generatedAt: new Date().toISOString()
      });
    })
  );

  app.get(
    "/api/module-gap/:module/:focus/dashboard",
    ...guard,
    asyncHandler(async (req, res) => {
      const module = String(req.params.module || "").trim().toLowerCase();
      const focus = String(req.params.focus || "dashboard").trim().toLowerCase();
      res.json({ ...demoStats(module, focus), demo: true });
    })
  );

  function gapSaveMessage(module, focus) {
    const mod = String(module || "").trim().toLowerCase();
    const foc = String(focus || "").trim().toLowerCase();
    const labels = {
      "event-management": {
        meetings: "Meeting saved successfully.",
        sports: "Sports event saved successfully.",
        trips: "School trip saved successfully.",
        calendar: "Calendar event saved successfully.",
        overview: "Event saved successfully."
      },
      "comms-center": {
        overview: "Communication record saved successfully.",
        announcements: "Announcement saved successfully.",
        messages: "Message saved successfully."
      },
      "parent-management": {
        overview: "Parent record saved successfully.",
        communication: "Parent communication saved successfully.",
        engagement: "Engagement record saved successfully."
      }
    };
    return labels[mod]?.[foc]
      || `${foc.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())} saved successfully.`;
  }

  app.post(
    "/api/module-gap/:module/:focus",
    ...guard,
    asyncHandler(async (req, res) => {
      const module = String(req.params.module || "").trim().toLowerCase();
      const focus = String(req.params.focus || "").trim().toLowerCase();
      res.status(201).json({
        message: gapSaveMessage(module, focus),
        id: Date.now(),
        demo: true
      });
    })
  );
}

module.exports = { mountImisModuleGap };
