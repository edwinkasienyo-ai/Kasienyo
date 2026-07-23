/** IMIS Hostel Management hub (rev332). */
(function (global) {
  const factory = global.IMIS_STANDALONE_HUB_FACTORY;
  if (!factory) return;

  const hub = factory({
    moduleId: "hostel-management",
    subIdPrefix: "hostel",
    focusKey: "hostelFocus",
    title: "Hostel Management",
    apiBase: "/api/hostel",
    kpiKeys: [
      { key: "total_beds", label: "Total beds" },
      { key: "occupied_beds", label: "Occupied" },
      { key: "vacant_beds", label: "Vacant" },
      { key: "pending_allocations", label: "Pending allocation" },
      { key: "checkins_today", label: "Check-ins today" },
      { key: "checkouts_today", label: "Check-outs today" },
      { key: "maintenance_requests", label: "Maintenance reqs" },
      { key: "discipline_cases", label: "Discipline cases" },
      { key: "visitors_today", label: "Visitors today" },
      { key: "occupancy_rate", label: "Occupancy %" }
    ],
    demoStats: {
      total_beds: 240,
      occupied_beds: 198,
      vacant_beds: 42,
      pending_allocations: 6,
      checkins_today: 3,
      checkouts_today: 1,
      maintenance_requests: 4,
      discipline_cases: 0,
      visitors_today: 2,
      occupancy_rate: 83
    },
    demoRows: {
      beds: [
        { id: 1, dorm: "North Wing A", room: "A-12", bed: "B2", learner: "John Kamau", grade: "G8", status: "Occupied" },
        { id: 2, dorm: "North Wing A", room: "A-14", bed: "B1", learner: "—", grade: "—", status: "Vacant" }
      ],
      requests: [
        { id: 1, req_ref: "HT-DEMO-001", learner: "Mary Achieng", type: "Bed change", reason: "Medical", status: "Submitted" },
        { id: 2, req_ref: "HT-DEMO-002", learner: "Peter Otieno", type: "Maintenance", reason: "Leaking tap", status: "In Progress" }
      ],
      checkin: [
        { id: 1, learner: "Jane Wambui", dorm: "South Wing B", checkin_date: "2026-06-15", status: "Checked in" }
      ]
    },
    submodules: {
      dashboard: { title: "Hostel Dashboard", subtitle: "Bed occupancy, allocations, and dormitory operations." },
      beds: {
        title: "Bed Allocation",
        subtitle: "Dormitory rooms and bed assignments.",
        entity: "beds",
        columns: ["Dorm", "Room", "Bed", "Learner", "Grade", "Status"],
        fields: [
          { name: "dorm", label: "Dorm / Wing" },
          { name: "room", label: "Room" },
          { name: "bed", label: "Bed" },
          { name: "learner", label: "Learner name" },
          { name: "grade", label: "Grade" }
        ],
        rowHtml: (r) =>
          `<tr><td>${r.dorm || ""}</td><td>${r.room || ""}</td><td>${r.bed || ""}</td><td>${r.learner || "—"}</td><td>${r.grade || ""}</td><td>${r.status || "Vacant"}</td></tr>`
      },
      requests: {
        title: "Hostel Requests",
        subtitle: "Bed changes, maintenance, and learner requests.",
        entity: "requests",
        columns: ["Ref", "Learner", "Type", "Reason", "Status"],
        fields: [
          { name: "learner", label: "Learner" },
          { name: "type", label: "Request type" },
          { name: "reason", label: "Reason", type: "textarea" }
        ],
        rowHtml: (r) =>
          `<tr><td>${r.req_ref || r.id}</td><td>${r.learner || ""}</td><td>${r.type || ""}</td><td>${r.reason || ""}</td><td>${r.status || "Submitted"}</td></tr>`
      },
      checkin: {
        title: "Check-in / Check-out",
        subtitle: "Boarding arrival and departure register.",
        entity: "checkin",
        columns: ["Learner", "Dorm", "Date", "Status"],
        fields: [
          { name: "learner", label: "Learner" },
          { name: "dorm", label: "Dorm" },
          { name: "checkin_date", label: "Date", type: "date" }
        ],
        rowHtml: (r) =>
          `<tr><td>${r.learner || ""}</td><td>${r.dorm || ""}</td><td>${r.checkin_date || ""}</td><td>${r.status || "Checked in"}</td></tr>`
      },
      reports: {
        title: "Hostel Reports",
        subtitle: "Occupancy and dormitory operations summary.",
        demoSummary:
          "HOSTEL REPORT (Demo)\n\nBeds: 240 | Occupied: 198 (83%)\nPending allocations: 6 | Maintenance: 4\n\nGenerated for SSD demonstration."
      },
      "dormitory-management": { title: "Dormitory Management", subtitle: "Dorm blocks, rooms, and capacity." },
      "hostel-attendance": { title: "Hostel Attendance", subtitle: "Boarder roll call and night checks." },
      "hostel-welfare": { title: "Hostel Welfare", subtitle: "Boarder welfare and pastoral care." },
      "hostel-discipline": { title: "Hostel Discipline", subtitle: "Hostel conduct and incident records." },
      "hostel-visitors": { title: "Hostel Visitors", subtitle: "Visitor register and access control." }
    }
  });

  global.IMIS_HOSTEL_HUB = { renderHostelHub: hub.renderHub, resolveFocus: hub.resolveFocus, SUBMODULES: hub.SUBMODULES };
})(typeof window !== "undefined" ? window : globalThis);
