/** IMIS Transport Management hub (rev332). */
(function (global) {
  const factory = global.IMIS_STANDALONE_HUB_FACTORY;
  if (!factory) return;

  const hub = factory({
    moduleId: "transport-management",
    subIdPrefix: "transport",
    focusKey: "transportFocus",
    title: "Transport Management",
    apiBase: "/api/transport",
    kpiKeys: [
      { key: "total_routes", label: "Routes" },
      { key: "active_buses", label: "Active buses" },
      { key: "learners_assigned", label: "Learners assigned" },
      { key: "pending_requests", label: "Pending requests" },
      { key: "fuel_budget_used", label: "Fuel budget %" },
      { key: "maintenance_due", label: "Maintenance due" },
      { key: "drivers_on_duty", label: "Drivers on duty" },
      { key: "incidents_month", label: "Incidents (mo)" },
      { key: "gps_tracked", label: "GPS tracked" },
      { key: "on_time_rate", label: "On-time %" }
    ],
    demoStats: {
      total_routes: 12,
      active_buses: 8,
      learners_assigned: 420,
      pending_requests: 7,
      fuel_budget_used: 64,
      maintenance_due: 2,
      drivers_on_duty: 6,
      incidents_month: 0,
      gps_tracked: 8,
      on_time_rate: 94
    },
    demoRows: {
      routes: [
        { id: 1, route_code: "RT-N01", name: "Nairobi West", stops: 8, distance_km: 24, status: "Active" },
        { id: 2, route_code: "RT-E02", name: "Eastlands Loop", stops: 6, distance_km: 18, status: "Active" }
      ],
      buses: [
        { id: 1, reg_no: "KCB 482A", route: "RT-N01", capacity: 52, driver: "James Mwangi", status: "On route" },
        { id: 2, reg_no: "KCB 913B", route: "RT-E02", capacity: 48, driver: "David Kiprop", status: "Garage" }
      ],
      requests: [
        { id: 1, req_ref: "TR-DEMO-001", learner: "Alice Njeri", route: "RT-N01", type: "New assignment", status: "Submitted" },
        { id: 2, req_ref: "TR-DEMO-002", learner: "Brian Ouma", route: "RT-E02", type: "Route change", status: "Approved" }
      ]
    },
    submodules: {
      dashboard: { title: "Transport Dashboard", subtitle: "Routes, fleet, and learner transport assignments." },
      routes: {
        title: "Route Management",
        subtitle: "School transport routes and stops.",
        entity: "routes",
        columns: ["Code", "Name", "Stops", "Distance (km)", "Status"],
        fields: [
          { name: "route_code", label: "Route code" },
          { name: "name", label: "Route name" },
          { name: "stops", label: "Stops", type: "number" },
          { name: "distance_km", label: "Distance (km)", type: "number" }
        ],
        rowHtml: (r) =>
          `<tr><td>${r.route_code || r.id}</td><td>${r.name || ""}</td><td>${r.stops ?? ""}</td><td>${r.distance_km ?? ""}</td><td>${r.status || "Active"}</td></tr>`
      },
      buses: {
        title: "Bus Allocation",
        subtitle: "Fleet register and route assignments.",
        entity: "buses",
        columns: ["Reg No.", "Route", "Capacity", "Driver", "Status"],
        fields: [
          { name: "reg_no", label: "Registration number" },
          { name: "route", label: "Route code" },
          { name: "capacity", label: "Capacity", type: "number" },
          { name: "driver", label: "Driver" }
        ],
        rowHtml: (r) =>
          `<tr><td>${r.reg_no || r.id}</td><td>${r.route || ""}</td><td>${r.capacity ?? ""}</td><td>${r.driver || ""}</td><td>${r.status || "Available"}</td></tr>`
      },
      requests: {
        title: "Transport Requests",
        subtitle: "Learner route assignment and change requests.",
        entity: "requests",
        columns: ["Ref", "Learner", "Route", "Type", "Status"],
        fields: [
          { name: "learner", label: "Learner" },
          { name: "route", label: "Route" },
          { name: "type", label: "Request type" }
        ],
        rowHtml: (r) =>
          `<tr><td>${r.req_ref || r.id}</td><td>${r.learner || ""}</td><td>${r.route || ""}</td><td>${r.type || ""}</td><td>${r.status || "Submitted"}</td></tr>`
      },
      reports: {
        title: "Transport Reports",
        subtitle: "Fleet utilization and route performance summary.",
        demoSummary:
          "TRANSPORT REPORT (Demo)\n\nRoutes: 12 | Buses: 8 | Learners: 420\nOn-time rate: 94% | Fuel budget used: 64%\n\nGenerated for SSD demonstration."
      },
      "vehicle-register": { title: "Vehicle Register", subtitle: "Fleet vehicles and roadworthiness." },
      "driver-register": { title: "Driver Register", subtitle: "Licensed drivers and assignments." },
      "vehicle-tracking": { title: "Vehicle Tracking", subtitle: "GPS and route adherence monitoring." },
      "fuel-management": { title: "Fuel Management", subtitle: "Fuel consumption and budget tracking." },
      "transport-analytics": { title: "Transport Analytics", subtitle: "Fleet performance and cost analytics." }
    }
  });

  global.IMIS_TRANSPORT_HUB = { renderTransportHub: hub.renderHub, resolveFocus: hub.resolveFocus, SUBMODULES: hub.SUBMODULES };
})(typeof window !== "undefined" ? window : globalThis);
