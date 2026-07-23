/** IMIS Laboratory Resource Management hub (rev336). */
(function (global) {
  const factory = global.IMIS_LABORATORY_FACTORY;
  if (!factory) return;

  const hub = factory.createLaboratoryHub({
    moduleId: "laboratory-management",
    subIdPrefix: "lab",
    focusKey: "labFocus",
    title: "Laboratory Management",
    submodules: {
      dashboard: { title: "Laboratory Dashboard", subtitle: "KPIs, charts, alerts." },
      "command-center": { title: "Laboratory Command Center", subtitle: "Operational overview." },
      "resource-register": { title: "Laboratory Resource Register", subtitle: "Master resource database." },
      "practical-requests": { title: "Practical Resource Requests", subtitle: "Teacher requests and technician workflow." },
      "stock-movements": { title: "Stock Movement Register", subtitle: "Issue, return, consumption, disposal, damage, transfer." },
      "expiry-alerts": { title: "Expiry Monitoring", subtitle: "Chemicals and reagents nearing expiry." },
      "procurement-queue": { title: "Procurement Auto-Queue", subtitle: "Auto-queued below reorder level." },
      "asset-lifecycle": { title: "Asset Lifecycle", subtitle: "Acquisition through retirement." },
      maintenance: { title: "Maintenance Register", subtitle: "Equipment maintenance records." },
      calibration: { title: "Calibration Register", subtitle: "Instrument calibration." },
      "chemical-safety": { title: "Chemical Safety Register", subtitle: "MSDS and handling." },
      incidents: { title: "Incident Register", subtitle: "Accidents and near-misses." },
      "safety-dashboard": { title: "Safety Dashboard", subtitle: "Compliance and alerts." },
      "access-register": { title: "Lab Access Register", subtitle: "Lab access log." },
      "practical-attendance": { title: "Practical Attendance", subtitle: "Learner practical attendance." },
      booking: { title: "Lab Booking", subtitle: "Room and equipment bookings." },
      forecast: { title: "Demand Forecast", subtitle: "Projected resource needs." },
      waste: { title: "Waste Disposal Register", subtitle: "Chemical and biological waste." },
      budget: { title: "Lab Budget", subtitle: "Budget tracking." },
      documents: { title: "Documents", subtitle: "SOPs and certificates." },
      inspections: { title: "Inspections", subtitle: "Safety inspections." },
      "lesson-register": { title: "Lesson Register", subtitle: "Practical lesson activities." },
      "equipment-receipts": { title: "Equipment Receipt Register", subtitle: "Received items register." },
      "audit-trail": { title: "Audit Trail", subtitle: "Lab action audit log." },
      reports: { title: "Laboratory Reports", subtitle: "Print and download reports." }
    }
  });

  global.IMIS_LABORATORY_HUB = {
    renderLaboratoryHub: hub.renderHub,
    resolveFocus: hub.resolveFocus,
    SUBMODULES: hub.SUBMODULES
  };
})(typeof window !== "undefined" ? window : globalThis);
