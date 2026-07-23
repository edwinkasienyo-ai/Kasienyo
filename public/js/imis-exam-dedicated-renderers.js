/**
 * IMIS Examination Engine — Dedicated archetype renderers (rev243).
 * Each archetype: unique operations, workflow stages, KPIs — wired to exam-engine APIs.
 */
(function (global) {
  const ENT = () => global.IMIS_EXAM_ENTERPRISE_LAYER || null;
  const REV = "rev244";

  function instQuery() {
    const inst = Number(global.dashboardSummaryInstitutionId || global.portalContext?.institution_id || global.IMIS_EXAM_ACADEMIC_CONTEXT?.institution_id || 0);
    return inst ? `?institution_id=${inst}` : "";
  }

  function apiBaseForTab(tab) {
    const key = String(tab || "").trim();
    if (key.startsWith("academic-") || ["curriculum-management", "learning-areas", "strands", "sub-strands", "competencies", "values", "pcis", "curriculum-coverage", "schemes-of-work", "lesson-plans", "teaching-resources", "class-management", "subject-allocation"].includes(key)) {
      return `/api/academic-engine/${key}`;
    }
    return `/api/exam-engine/${key}`;
  }

  async function apiFetch(path, opts = {}) {
    const token = String(localStorage.getItem("token") || "").trim();
    const res = await fetch(path, {
      ...opts,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(opts.headers || {})
      }
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || res.statusText || "Request failed");
    }
    return res.json();
  }

  function esc(text) {
    if (typeof escapeHtml === "function") return escapeHtml(text);
    const d = document.createElement("div");
    d.textContent = String(text ?? "");
    return d.innerHTML;
  }

  function escAttr(t) {
    return String(t ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  }

  function renderPeerLink(spec) {
    const B = global.IMIS_ENGINE_BOUNDARY;
    if (!B?.peerInOtherEngine) return "";
    const tab = spec.examTab || "";
    const fromEngine = B.isAcademicOnly?.(tab) ? "academic" : "exam";
    const peer = B.peerInOtherEngine(tab, fromEngine);
    if (!peer) return "";
    const label = fromEngine === "academic" ? "Related: Examination Engine" : "Related: Academic Engine";
    return `<button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-engine-peer="${escAttr(peer)}" data-peer-from="${escAttr(fromEngine)}">${esc(label)}</button>`;
  }

  function renderHeader(spec, section, icon) {
    return `<header class="imis-exam-mod-header imis-exam-mod-header--dedicated">
      <h5><i class="fa-solid ${icon}" aria-hidden="true"></i> ${esc(spec.label)}</h5>
      <p class="small-note imis-exam-mod-purpose">${esc(spec.purpose)}</p>
      <span class="imis-exam-archetype-badge">${esc(spec.archetype)}</span>
      ${renderPeerLink(spec)}
    </header>`;
  }

  function renderOpsGrid(ops, prefix) {
    return `<div class="imis-exam-ops-grid" data-ops-prefix="${escAttr(prefix)}">
      ${ops.map((op, i) => `<button type="button" class="ax-btn ax-btn--${op.tone || "process"} ax-btn--sm" data-dedicated-op="${escAttr(op.id)}" title="${escAttr(op.hint || "")}"><i class="fa-solid ${op.icon}" aria-hidden="true"></i> ${esc(op.label)}</button>`).join("")}
    </div>`;
  }

  function renderKpiRow(kpis) {
    return `<div class="imis-exam-dedicated-kpis">${kpis.map((k) => `<article class="imis-exam-kpi-card" data-kpi-id="${escAttr(k.id)}"><span class="imis-exam-kpi-card__label">${esc(k.label)}</span><strong class="imis-exam-kpi-card__value">${esc(k.value ?? "—")}</strong></article>`).join("")}</div>`;
  }

  function renderWorkflowPipeline(stages) {
    return `<div class="imis-exam-workflow-pipeline">${stages.map((s, i) => `<span class="imis-exam-wf-stage${i === 0 ? " is-active" : ""}" data-wf-stage="${escAttr(s)}">${esc(s)}</span>`).join('<i class="fa-solid fa-chevron-right imis-exam-wf-arrow" aria-hidden="true"></i>')}</div>`;
  }

  function renderDataTable(columns, emptyMsg) {
    return `<table class="imis-exam-table imis-exam-mod-table imis-exam-dedicated-table">
      <thead><tr>${columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
      <tbody><tr><td colspan="${columns.length}" class="small-note">${esc(emptyMsg)}</td></tr></tbody>
    </table>`;
  }

  function renderFormFields(fields) {
    return `<form class="exam-gen-pane-gold imis-exam-dedicated-form">
      <div class="exam-gen-row exam-gen-row--${Math.min(fields.length, 4)}">
        ${fields.map((f) => `<label><span>${esc(f.label)}</span>${f.type === "select"
    ? `<select name="${escAttr(f.name)}">${(f.options || []).map((o) => `<option>${esc(o)}</option>`).join("")}</select>`
    : `<input type="${escAttr(f.type || "text")}" name="${escAttr(f.name)}" placeholder="${escAttr(f.placeholder || "")}"${f.min != null ? ` min="${f.min}"` : ""}${f.max != null ? ` max="${f.max}"` : ""} />`}</label>`).join("")}
      </div>
      <button type="submit" class="ax-btn ax-btn--save ax-btn--sm">Save ${esc(fields[0]?.context || "record")}</button>
    </form>`;
  }

  /** Unique profile per archetype — operations, KPIs, workflow, forms differ structurally. */
  const DEDICATED_PROFILES = {
    "registration-desk-renderer": {
      icon: "fa-id-card", layout: "registration",
      ops: [{ id: "open-period", label: "Open Period", icon: "fa-calendar-plus", tone: "save" }, { id: "register-batch", label: "Register Learners", icon: "fa-users", tone: "process" }, { id: "close-period", label: "Close Registration", icon: "fa-lock", tone: "view" }],
      kpis: [{ id: "registered", label: "Registered" }, { id: "eligible", label: "Eligible" }, { id: "pending", label: "Pending" }],
      workflow: ["Open Period", "Select Eligible", "Register Sessions", "Special Cases", "Close → Planning"],
      fields: [{ label: "Period From", name: "period_from", type: "date" }, { label: "Period To", name: "period_to", type: "date" }, { label: "Grade/Stream", name: "grade_stream", placeholder: "Grade 7 East" }, { label: "Session", name: "session", type: "select", options: ["CAT", "End Term", "KCPE"] }],
      columns: ["Learner", "ADM No", "Grade", "Session", "Status"]
    },
    "planning-calendar-renderer": {
      icon: "fa-calendar-days", layout: "planning-cal",
      ops: [{ id: "import-reg", label: "Import Registration", icon: "fa-file-import" }, { id: "map-slots", label: "Map Subject Slots", icon: "fa-table" }, { id: "detect-conflicts", label: "Detect Conflicts", icon: "fa-triangle-exclamation", tone: "view" }, { id: "submit-approval", label: "Submit for HOI", icon: "fa-paper-plane", tone: "save" }],
      kpis: [{ id: "slots", label: "Exam Slots" }, { id: "conflicts", label: "Conflicts" }, { id: "subjects", label: "Subjects Mapped" }],
      workflow: ["Load Counts", "Map Slots", "Pre-assign Invigilators", "Resolve Conflicts", "Draft Timetable", "HOI Approval"],
      fields: [{ label: "Week", name: "week", type: "select", options: ["Week 1", "Week 2", "Week 3"] }, { label: "Subject", name: "subject", placeholder: "Mathematics" }, { label: "Duration (min)", name: "duration", type: "number", min: 30, max: 180 }, { label: "Invigilator", name: "invigilator", placeholder: "Staff name" }],
      columns: ["Date", "Subject", "Grade", "Room", "Invigilator"]
    },
    "seating-map-renderer": {
      icon: "fa-chair", layout: "seating",
      ops: [{ id: "load-rooms", label: "Load Rooms", icon: "fa-door-open" }, { id: "auto-assign", label: "Auto-Assign Seats", icon: "fa-wand-magic-sparkles" }, { id: "edit-map", label: "Edit Seating Map", icon: "fa-map" }, { id: "print-plans", label: "Print Plans", icon: "fa-print", tone: "view" }],
      kpis: [{ id: "rooms", label: "Rooms" }, { id: "capacity", label: "Capacity" }, { id: "assigned", label: "Assigned" }],
      workflow: ["Load Rooms", "Set Capacity", "Auto-Assign", "Visual Edit", "PDF Plans", "Admit Cards"],
      fields: [{ label: "Room", name: "room", placeholder: "Hall A" }, { label: "Exam Capacity", name: "capacity", type: "number" }, { label: "Assignment Mode", name: "mode", type: "select", options: ["Alphabetical", "Random", "Special Needs First"] }],
      columns: ["Learner", "Room", "Seat", "Special Needs"]
    },
    "invigilation-roster-renderer": {
      icon: "fa-user-shield", layout: "invigilation",
      ops: [{ id: "load-staff", label: "Load Staff", icon: "fa-users-gear" }, { id: "assign-chief", label: "Assign Chief", icon: "fa-star" }, { id: "assign-assistants", label: "Assign Assistants", icon: "fa-user-plus" }, { id: "notify-duty", label: "Notify Duty", icon: "fa-bell", tone: "save" }],
      kpis: [{ id: "halls", label: "Halls Covered" }, { id: "staff", label: "Staff Assigned" }, { id: "gaps", label: "Coverage Gaps" }],
      workflow: ["Load Staff", "Chief per Hall", "Assistants (1:30)", "Rule Check", "Roster PDF", "Notifications"],
      fields: [{ label: "Hall", name: "hall" }, { label: "Chief Invigilator", name: "chief" }, { label: "Assistants", name: "assistants", placeholder: "2 required" }, { label: "Rule: No Own Class", name: "rule", type: "select", options: ["Enforced", "Override with approval"] }],
      columns: ["Hall", "Session", "Chief", "Assistants", "Status"]
    },
    "administration-checklist-renderer": {
      icon: "fa-clipboard-check", layout: "administration",
      ops: [{ id: "pre-exam", label: "Pre-Exam Checklist", icon: "fa-list-check" }, { id: "day-of", label: "Day-of Confirm", icon: "fa-calendar-day" }, { id: "log-incident", label: "Log Incident", icon: "fa-triangle-exclamation", tone: "view" }, { id: "handover", label: "Script Handover", icon: "fa-right-left" }],
      kpis: [{ id: "checklist", label: "Checklist %" }, { id: "incidents", label: "Incidents" }, { id: "handover", label: "Handover Log" }],
      workflow: ["Papers Printed", "Day-of Coverage", "Incidents", "Post-exam Seal", "Handover Log", "Close → Scripts"],
      fields: [{ label: "Checklist Item", name: "item", type: "select", options: ["Papers printed", "Sealed", "Distributed", "Invigilation OK"] }, { label: "Verified By", name: "verifier" }, { label: "Incident Type", name: "incident", type: "select", options: ["None", "Missing paper", "Malpractice", "Medical"] }],
      columns: ["Item", "Status", "Verified By", "Time"]
    },
    "schedule-grid-renderer": {
      icon: "fa-table-cells", layout: "timetable",
      ops: [{ id: "import-planning", label: "Import Planning", icon: "fa-file-import" }, { id: "auto-generate", label: "Auto-Generate", icon: "fa-wand-magic-sparkles" }, { id: "drag-adjust", label: "Manual Adjust", icon: "fa-hand" }, { id: "publish", label: "Publish Timetable", icon: "fa-bullhorn", tone: "save" }],
      kpis: [{ id: "sessions", label: "Sessions" }, { id: "conflicts", label: "Conflicts" }, { id: "published", label: "Published" }],
      workflow: ["Import Slots", "Constraint Solve", "Manual Edit", "Preview", "Publish", "Notify"],
      fields: [{ label: "Day", name: "day", type: "date" }, { label: "Start Time", name: "start", type: "time" }, { label: "Subject", name: "subject" }, { label: "Room", name: "room" }],
      columns: ["Day", "Time", "Subject", "Grade", "Room"]
    },
    "assessment-repository-renderer": {
      icon: "fa-folder-open", layout: "assessment-bank",
      ops: [{ id: "browse", label: "Browse Past", icon: "fa-magnifying-glass" }, { id: "clone", label: "Clone Assessment", icon: "fa-copy", tone: "save" }, { id: "tag", label: "Tag & Categorize", icon: "fa-tags" }, { id: "version", label: "Version Control", icon: "fa-code-branch" }],
      kpis: [{ id: "total", label: "Assessments" }, { id: "drafts", label: "Drafts" }, { id: "approved", label: "Approved" }],
      workflow: ["Browse", "Filter", "Clone", "Tag", "Draft → Approved → Archived"],
      fields: [{ label: "Year/Term", name: "year_term" }, { label: "Grade", name: "grade" }, { label: "Type", name: "type", type: "select", options: ["CAT", "Exam", "Project"] }, { label: "Learning Area", name: "la" }],
      columns: ["Title", "Type", "Grade", "Term", "Version", "Status"]
    },
    "scheme-builder-renderer": {
      icon: "fa-list-ol", layout: "marking-scheme",
      ops: [{ id: "link-paper", label: "Link Paper", icon: "fa-link" }, { id: "enter-answers", label: "Enter Answers", icon: "fa-pen" }, { id: "tolerance", label: "Tolerance Rules", icon: "fa-sliders" }, { id: "approve", label: "HoD Approve", icon: "fa-check", tone: "save" }],
      kpis: [{ id: "questions", label: "Questions" }, { id: "marks", label: "Total Marks" }, { id: "approved", label: "Approved" }],
      workflow: ["Link Paper", "Per-Question Marks", "Tolerance", "HoD Review", "Publish → Marking"],
      fields: [{ label: "Paper ID", name: "paper_id" }, { label: "Question No", name: "q_no", type: "number" }, { label: "Expected Answer", name: "answer" }, { label: "Marks", name: "marks", type: "number" }],
      columns: ["Q#", "Answer", "Marks", "Tolerance", "Notes"]
    },
    "notes-editor-renderer": {
      icon: "fa-note-sticky", layout: "notes",
      ops: [{ id: "create", label: "Create Notes", icon: "fa-plus", tone: "save" }, { id: "attach", label: "Attach Resources", icon: "fa-paperclip" }, { id: "version", label: "Version History", icon: "fa-clock-rotate-left" }, { id: "share", label: "Share", icon: "fa-share-nodes" }],
      kpis: [{ id: "notes", label: "Notes" }, { id: "shared", label: "Shared" }, { id: "views", label: "Views" }],
      workflow: ["Select Scope", "Author Content", "Attach", "Version", "Share", "Library Link"],
      fields: [{ label: "Grade", name: "grade" }, { label: "Learning Area", name: "la" }, { label: "Strand/Week", name: "strand_week" }, { label: "Audience", name: "audience", type: "select", options: ["Teachers", "Learners", "Both"] }],
      columns: ["Title", "Grade", "LA", "Week", "Version", "Status"]
    },
    "resource-library-renderer": {
      icon: "fa-books", layout: "library",
      ops: [{ id: "upload", label: "Upload", icon: "fa-upload", tone: "save" }, { id: "search", label: "Search", icon: "fa-magnifying-glass" }, { id: "permissions", label: "Permissions", icon: "fa-lock" }, { id: "supersede", label: "Supersede Version", icon: "fa-arrow-up" }],
      kpis: [{ id: "items", label: "Items" }, { id: "downloads", label: "Downloads" }, { id: "outdated", label: "Outdated" }],
      workflow: ["Upload", "Tag", "Search", "Permissions", "Version", "Archive"],
      fields: [{ label: "Title", name: "title" }, { label: "Type", name: "type", type: "select", options: ["PDF", "DOCX", "Image", "Video"] }, { label: "Grade", name: "grade" }, { label: "Access", name: "access", type: "select", options: ["Teachers", "All Staff", "Learners"] }],
      columns: ["Title", "Type", "Grade", "LA", "Access", "Version"]
    },
    "ranking-engine-renderer": {
      icon: "fa-ranking-star", layout: "ranking",
      ops: [{ id: "select-scope", label: "Select Scope", icon: "fa-filter" }, { id: "generate", label: "Generate Ranking", icon: "fa-calculator", tone: "process" }, { id: "merit-list", label: "Merit List", icon: "fa-trophy" }, { id: "export-pdf", label: "Export PDF", icon: "fa-file-pdf", tone: "view" }],
      kpis: [{ id: "ranked", label: "Ranked" }, { id: "ties", label: "Ties" }, { id: "scope", label: "Scope" }],
      workflow: ["Select Scope", "Ranking Basis", "Tie-break Rules", "Merit List", "Export"],
      fields: [{ label: "Scope", name: "scope", type: "select", options: ["Class", "Stream", "Grade", "School"] }, { label: "Basis", name: "basis", type: "select", options: ["Total Marks", "Mean Score", "CBC Performance"] }, { label: "Term", name: "term" }],
      columns: ["Position", "Learner", "Total", "Mean", "Band"]
    },
    "position-engine-renderer": {
      icon: "fa-arrow-up-wide-short", layout: "position",
      ops: [{ id: "calculate", label: "Calculate Positions", icon: "fa-calculator", tone: "process" }, { id: "handle-ties", label: "Handle Ties", icon: "fa-equals" }, { id: "movement", label: "Term Movement", icon: "fa-chart-line" }, { id: "feed-portal", label: "Feed Portal", icon: "fa-share", tone: "save" }],
      kpis: [{ id: "positions", label: "Positions Set" }, { id: "moved-up", label: "Moved Up" }, { id: "moved-down", label: "Moved Down" }],
      workflow: ["Calculate", "Tie Rules", "Movement vs Prev Term", "Report Cards", "Parent Portal"],
      fields: [{ label: "Cohort", name: "cohort", type: "select", options: ["Class", "Stream", "Grade"] }, { label: "Term", name: "term" }, { label: "Tie Mode", name: "tie", type: "select", options: ["Standard Skip", "Dense Rank"] }],
      columns: ["Learner", "Position", "Prev Position", "Movement", "Class"]
    },
    "transcript-builder-renderer": {
      icon: "fa-scroll", layout: "transcript",
      ops: [{ id: "select-learner", label: "Select Learner", icon: "fa-user-graduate" }, { id: "generate", label: "Generate Transcript", icon: "fa-file-lines", tone: "process" }, { id: "hoi-sign", label: "HOI Signature", icon: "fa-signature" }, { id: "secure-pdf", label: "Secure PDF", icon: "fa-shield", tone: "view" }],
      kpis: [{ id: "years", label: "Years Covered" }, { id: "subjects", label: "Subjects" }, { id: "verified", label: "Verified" }],
      workflow: ["Select Learner", "Cumulative Data", "HOI Sign", "Seal", "Verification Code", "Export"],
      fields: [{ label: "Learner ADM", name: "adm" }, { label: "Include Years", name: "years" }, { label: "Format", name: "format", type: "select", options: ["Official PDF", "Summary"] }],
      columns: ["Year", "Term", "Subject", "Mark", "Band", "Position"]
    },
    "certificate-generator-renderer": {
      icon: "fa-certificate", layout: "certificate",
      ops: [{ id: "select-batch", label: "Select Batch", icon: "fa-users" }, { id: "load-template", label: "Load Template", icon: "fa-file-image" }, { id: "batch-pdf", label: "Batch PDF", icon: "fa-print", tone: "process" }, { id: "serial", label: "Assign Serials", icon: "fa-hashtag" }],
      kpis: [{ id: "batch", label: "Batch Size" }, { id: "generated", label: "Generated" }, { id: "serials", label: "Serials" }],
      workflow: ["Graduation Batch", "Template", "Populate", "HOI Sign", "Serial #", "Print Queue"],
      fields: [{ label: "Graduation Batch", name: "batch" }, { label: "Template", name: "template", type: "select", options: ["Grade 6", "Grade 9", "Grade 12"] }, { label: "Date", name: "date", type: "date" }],
      columns: ["Learner", "Grade Completed", "Serial", "Status"]
    },
    "awards-registry-renderer": {
      icon: "fa-medal", layout: "awards",
      ops: [{ id: "define-category", label: "Define Category", icon: "fa-plus" }, { id: "auto-nominate", label: "Auto-Nominate", icon: "fa-wand-magic-sparkles", tone: "process" }, { id: "hoi-confirm", label: "HOI Confirm", icon: "fa-check", tone: "save" }, { id: "announce", label: "Announce", icon: "fa-bullhorn" }],
      kpis: [{ id: "categories", label: "Categories" }, { id: "nominees", label: "Nominees" }, { id: "confirmed", label: "Confirmed" }],
      workflow: ["Define Categories", "Set Criteria", "Auto-Nominate", "HOI Confirm", "Certificates", "Assembly Notify"],
      fields: [{ label: "Category", name: "category", type: "select", options: ["Academic Excellence", "Best in Subject", "Most Improved"] }, { label: "Criteria", name: "criteria" }, { label: "Grade Scope", name: "grade" }],
      columns: ["Category", "Learner", "Criteria Met", "HOI Status"]
    },
    "appeals-queue-renderer": {
      icon: "fa-scale-balanced", layout: "appeals",
      ops: [{ id: "log-appeal", label: "Log Appeal", icon: "fa-inbox", tone: "save" }, { id: "retrieve-script", label: "Retrieve Script", icon: "fa-file" }, { id: "remark", label: "Independent Remark", icon: "fa-pen" }, { id: "decision", label: "Panel Decision", icon: "fa-gavel", tone: "process" }],
      kpis: [{ id: "open", label: "Open Appeals" }, { id: "remarked", label: "Remarked" }, { id: "upheld", label: "Upheld" }],
      workflow: ["Submit", "Log", "Retrieve Script", "Re-mark", "Panel Review", "Notify Parent", "Update Gradebook"],
      fields: [{ label: "Learner", name: "learner" }, { label: "Subject", name: "subject" }, { label: "Grounds", name: "grounds" }, { label: "Source", name: "source", type: "select", options: ["Portal", "Physical Form"] }],
      columns: ["Appeal ID", "Learner", "Subject", "Status", "Decision"]
    },
    "comm-hub-renderer": {
      icon: "fa-comments", layout: "communication",
      ops: [{ id: "compose", label: "Compose", icon: "fa-pen", tone: "save" }, { id: "sms", label: "Send SMS", icon: "fa-mobile" }, { id: "email", label: "Send Email", icon: "fa-envelope" }, { id: "portal-link", label: "Portal Link", icon: "fa-link", tone: "view" }],
      kpis: [{ id: "sent", label: "Sent" }, { id: "delivered", label: "Delivered" }, { id: "opt-out", label: "Opt-outs" }],
      workflow: ["Trigger Event", "Compose Message", "Channel Select", "Send", "Delivery Track", "Opt-in/out"],
      fields: [{ label: "Audience", name: "audience", type: "select", options: ["Parents", "Learners", "Teachers"] }, { label: "Channel", name: "channel", type: "select", options: ["SMS", "Email", "WhatsApp", "Portal"] }, { label: "Template", name: "template" }],
      columns: ["Recipient", "Channel", "Event", "Status", "Sent At"]
    },
    "attendance-roster-renderer": {
      icon: "fa-clipboard-user", layout: "attendance",
      ops: [{ id: "load-session", label: "Load Session", icon: "fa-door-open" }, { id: "mark-present", label: "Mark Present", icon: "fa-check", tone: "save" }, { id: "absent-report", label: "Absentee Report", icon: "fa-file" }, { id: "lock", label: "Lock Attendance", icon: "fa-lock", tone: "view" }],
      kpis: [{ id: "present", label: "Present" }, { id: "absent", label: "Absent" }, { id: "late", label: "Late" }],
      workflow: ["Load Register", "Mark Status", "Reason Codes", "Absentee Report", "Lock → Marking"],
      fields: [{ label: "Session", name: "session" }, { label: "Room", name: "room" }, { label: "Status", name: "status", type: "select", options: ["Present", "Absent", "Late", "Sick"] }],
      columns: ["Learner", "ADM", "Seat", "Status", "Reason"]
    },
    "security-monitor-renderer": {
      icon: "fa-shield-virus", layout: "script-security",
      ops: [{ id: "seal-log", label: "Seal Verification", icon: "fa-stamp" }, { id: "cctv-log", label: "CCTV Incident", icon: "fa-video" }, { id: "malpractice", label: "Log Malpractice", icon: "fa-triangle-exclamation", tone: "view" }, { id: "escalate", label: "Escalate Board", icon: "fa-arrow-up", tone: "process" }],
      kpis: [{ id: "seals", label: "Seals Verified" }, { id: "incidents", label: "Incidents" }, { id: "escalated", label: "Escalated" }],
      workflow: ["Seal Check", "Surveillance Log", "Malpractice Record", "Missing Script", "Escalation", "Board Report"],
      fields: [{ label: "Incident Type", name: "type", type: "select", options: ["Seal breach", "CCTV", "Malpractice", "Missing script"] }, { label: "Room/Session", name: "location" }, { label: "Details", name: "details" }],
      columns: ["Incident ID", "Type", "Location", "Severity", "Status"]
    },
    "cbc-analytics-renderer": {
      icon: "fa-chart-pie", layout: "cbc-analytics",
      ops: [{ id: "band-dist", label: "Band Distribution", icon: "fa-chart-pie" }, { id: "strand-break", label: "Strand Breakdown", icon: "fa-sitemap" }, { id: "pci-trends", label: "PCI Trends", icon: "fa-chart-line" }, { id: "benchmark", label: "Benchmarks", icon: "fa-scale-balanced", tone: "view" }],
      kpis: [{ id: "ee-pct", label: "% EE" }, { id: "me-pct", label: "% ME" }, { id: "gaps", label: "Gap Areas" }],
      workflow: ["Filter LA/Grade", "EE/ME/AE/BE/EM Dist", "Strand Drill", "Competency Rates", "PCI/Values", "County Compare"],
      fields: [{ label: "Learning Area", name: "la" }, { label: "Grade", name: "grade" }, { label: "Benchmark", name: "benchmark", type: "select", options: ["Institution", "County", "National"] }],
      columns: ["LA", "EE%", "ME%", "AE%", "BE%", "Trend"]
    },
    "competency-analytics-renderer": {
      icon: "fa-brain", layout: "competency-analytics",
      ops: [{ id: "achievement-rates", label: "Achievement Rates", icon: "fa-percent" }, { id: "gap-analysis", label: "Gap Analysis", icon: "fa-magnifying-glass-chart" }, { id: "coverage", label: "Teacher Coverage", icon: "fa-chalkboard-user" }, { id: "timelines", label: "Progress Timelines", icon: "fa-timeline", tone: "view" }],
      kpis: [{ id: "competencies", label: "Competencies" }, { id: "be-rate", label: "BE Rate" }, { id: "coverage", label: "Coverage %" }],
      workflow: ["By Grade/LA", "Gap IDs", "Teacher Coverage", "Learner Timelines", "Intervention Link"],
      fields: [{ label: "Competency", name: "competency" }, { label: "Grade", name: "grade" }, { label: "Gap Threshold", name: "threshold", type: "select", options: ["AE+BE > 30%", "BE > 15%"] }],
      columns: ["Competency", "Grade", "EE%", "BE%", "Gap Flag"]
    },
    "institutional-analytics-renderer": {
      icon: "fa-building-columns", layout: "institutional",
      ops: [{ id: "kpi-dash", label: "KPI Dashboard", icon: "fa-gauge-high" }, { id: "yoy", label: "Year-on-Year", icon: "fa-chart-line" }, { id: "staff-perf", label: "Staff Metrics", icon: "fa-users" }, { id: "resources", label: "Resource Util", icon: "fa-boxes-stacked", tone: "view" }],
      kpis: [{ id: "enrollment", label: "Enrollment" }, { id: "completion", label: "Assessment Completion" }, { id: "compliance", label: "CBC Compliance" }],
      workflow: ["Enrollment KPIs", "Attendance", "Assessment Completion", "YoY Compare", "Staff Perf", "Resources"],
      fields: [{ label: "Metric", name: "metric", type: "select", options: ["Enrollment", "Attendance", "Assessment", "CBC Compliance"] }, { label: "Compare Year", name: "compare_year" }],
      columns: ["KPI", "Current", "Previous", "Change", "Target"]
    },
    "ai-paper-assist-renderer": {
      icon: "fa-wand-magic-sparkles", layout: "ai-exam-gen",
      ops: [{ id: "input-params", label: "Set Parameters", icon: "fa-sliders" }, { id: "generate", label: "AI Generate", icon: "fa-robot", tone: "process" }, { id: "review", label: "Human Review", icon: "fa-eye" }, { id: "export-pipeline", label: "Export Pipeline", icon: "fa-file-export", tone: "save" }],
      kpis: [{ id: "generated", label: "Questions Gen" }, { id: "accepted", label: "Accepted" }, { id: "rejected", label: "Rejected" }],
      workflow: ["Input Params", "AI Generate", "Review Each", "Modify", "Format Paper", "→ Exam Generation"],
      fields: [{ label: "Grade", name: "grade" }, { label: "Learning Area", name: "la" }, { label: "Difficulty", name: "difficulty", type: "select", options: ["Easy", "Medium", "Hard"] }, { label: "Total Marks", name: "marks", type: "number" }],
      columns: ["Q#", "Type", "Difficulty", "AI Confidence", "Status"]
    },
    "recovery-console-renderer": {
      icon: "fa-rotate-left", layout: "recovery",
      ops: [{ id: "point-in-time", label: "Point-in-Time", icon: "fa-clock" }, { id: "selective", label: "Selective Recovery", icon: "fa-filter" }, { id: "restore", label: "Restore", icon: "fa-rotate-left", tone: "process" }, { id: "recovery-log", label: "Recovery Log", icon: "fa-list", tone: "view" }],
      kpis: [{ id: "recoverable", label: "Recoverable" }, { id: "restored", label: "Restored" }, { id: "failed", label: "Failed" }],
      workflow: ["Identify Loss", "Point-in-Time", "Selective Scope", "Restore", "Verify", "Log"],
      fields: [{ label: "Recovery Point", name: "point", type: "date" }, { label: "Scope", name: "scope", type: "select", options: ["Full Session", "Learner Marks", "Single Record"] }, { label: "Record ID", name: "record_id" }],
      columns: ["Recovery ID", "Scope", "Point", "Actor", "Status"]
    },
    "integration-hub-renderer": {
      icon: "fa-plug", layout: "integration-hub",
      ops: [{ id: "connections", label: "Connections", icon: "fa-link" }, { id: "event-bus", label: "Event Bus", icon: "fa-bolt" }, { id: "health", label: "Health Check", icon: "fa-heart-pulse" }, { id: "sync", label: "Sync Config", icon: "fa-arrows-rotate", tone: "save" }],
      kpis: [{ id: "connected", label: "Connected" }, { id: "events", label: "Events/min" }, { id: "errors", label: "Sync Errors" }],
      workflow: ["Main Dashboard", "Academic Analytics", "Operations", "Event Bus Wire", "Health Monitor"],
      fields: [{ label: "Target Engine", name: "engine", type: "select", options: ["Main Dashboard", "Academic Analytics", "Operations Center", "Notification Engine"] }, { label: "Sync Mode", name: "mode", type: "select", options: ["Real-time", "Batch", "On-demand"] }],
      columns: ["Engine", "Status", "Last Sync", "Events", "Errors"]
    },
    "audit-trail-renderer": {
      icon: "fa-shield-halved", layout: "audit-command",
      ops: [{ id: "filter", label: "Filter Stream", icon: "fa-filter" }, { id: "diff-view", label: "Before/After Diff", icon: "fa-code-compare" }, { id: "flag", label: "Flag Suspicious", icon: "fa-flag", tone: "view" }, { id: "export", label: "Export Report", icon: "fa-file-export", tone: "save" }],
      kpis: [{ id: "mutations", label: "Mutations" }, { id: "flagged", label: "Flagged" }, { id: "actors", label: "Actors" }],
      workflow: ["Select Scope", "Filter Actor/Module/Date", "Mutation Stream", "Diff View", "Flag Review", "Export PDF/CSV"],
      fields: [{ label: "Scope", name: "scope", type: "select", options: ["Institution", "County", "National"] }, { label: "Actor", name: "actor" }, { label: "Mutation Type", name: "mutation", type: "select", options: ["create", "update", "delete", "approve"] }, { label: "Date From", name: "from", type: "date" }],
      columns: ["Time", "Actor", "Module", "Action", "Entity"]
    },
    "calendar-sync-renderer": {
      icon: "fa-calendar", layout: "calendar-sync",
      ops: [{ id: "sync-dates", label: "Sync Exam Dates", icon: "fa-arrows-rotate" }, { id: "block-holidays", label: "Block Holidays", icon: "fa-umbrella-beach" }, { id: "overlay", label: "Calendar Overlay", icon: "fa-layer-group" }, { id: "export-ical", label: "Export iCal", icon: "fa-download", tone: "view" }],
      kpis: [{ id: "exam-dates", label: "Exam Dates" }, { id: "conflicts", label: "Conflicts" }, { id: "holidays", label: "Holidays Blocked" }],
      workflow: ["Sync Academic Cal", "Block Holidays", "Overlay Timetable", "Conflict Detect", "Export iCal"],
      fields: [{ label: "Academic Year", name: "year" }, { label: "Term", name: "term" }, { label: "Holiday Source", name: "holiday_src", type: "select", options: ["National", "Institution"] }],
      columns: ["Date", "Event", "Type", "Conflict", "Status"]
    },
    "learner-profile-renderer": {
      icon: "fa-user-graduate", layout: "learner-profile",
      ops: [{ id: "view-timeline", label: "Achievement Timeline", icon: "fa-timeline" }, { id: "attendance", label: "Attendance Record", icon: "fa-calendar-check" }, { id: "interventions", label: "Interventions", icon: "fa-hand-holding-heart" }, { id: "export-pdf", label: "Export Profile", icon: "fa-file-pdf", tone: "view" }],
      kpis: [{ id: "assessments", label: "Assessments" }, { id: "competencies", label: "Competencies" }, { id: "attendance-pct", label: "Attendance %" }],
      workflow: ["Select Learner", "All Results", "CBC Timeline", "Attendance", "Interventions", "PDF Profile"],
      fields: [{ label: "Learner ADM", name: "adm" }, { label: "Include Years", name: "years" }, { label: "Sections", name: "sections", type: "select", options: ["All", "Results Only", "CBC Only"] }],
      columns: ["Year", "Term", "Assessment", "Band", "Competency"]
    },
    "teacher-workbench-renderer": {
      icon: "fa-chalkboard-teacher", layout: "teacher-workbench",
      ops: [{ id: "pending-tasks", label: "Pending Tasks", icon: "fa-list-check" }, { id: "quick-entry", label: "Quick Mark Entry", icon: "fa-pen" }, { id: "observation", label: "CBC Observation", icon: "fa-eye" }, { id: "resources", label: "Resources", icon: "fa-folder", tone: "view" }],
      kpis: [{ id: "pending", label: "Pending Tasks" }, { id: "marking", label: "Marking Due" }, { id: "classes", label: "My Classes" }],
      workflow: ["Dashboard Tasks", "Mark Entry", "Observation", "Comments", "Resources", "Class Summary"],
      fields: [{ label: "Task Type", name: "task", type: "select", options: ["Marking", "Moderation", "Approval", "Observation"] }, { label: "Class", name: "class" }, { label: "Due Date", name: "due", type: "date" }],
      columns: ["Task", "Class", "Due", "Priority", "Status"]
    }
  };

  /** Self-referencing dedicated keys from master ARCHETYPE map. */
  const SELF_DEDICATED = [
    "command-centre-renderer", "policy-config-renderer", "curriculum-editor-renderer",
    "framework-matrix-renderer", "achievement-bands-renderer", "governance-gates-renderer",
    "approval-matrix-renderer", "operations-command-renderer", "artifact-factory-renderer",
    "paper-generation-renderer", "item-repository-renderer", "homework-renderer",
    "assignment-renderer", "project-renderer", "practical-renderer", "oral-renderer",
    "observation-renderer", "portfolio-renderer", "continuous-renderer", "cbc-assessment-renderer",
    "competency-tracker-renderer", "script-inventory-renderer", "mark-capture-renderer",
    "marking-queue-renderer", "moderation-queue-renderer", "verification-checklist-renderer",
    "results-engine-renderer", "gradebook-matrix-renderer", "report-builder-renderer",
    "promotion-decisions-renderer", "graduation-decisions-renderer", "analytics-dashboard-renderer",
    "rollup-analytics-renderer", "ai-assistant-renderer", "ai-marking-assist-renderer",
    "ai-moderation-assist-renderer", "ai-predictor-renderer", "ai-risk-detector-renderer",
    "ai-comment-gen-renderer", "ai-report-gen-renderer", "compliance-checklist-renderer",
    "archive-browser-renderer", "backup-console-renderer", "api-console-renderer",
    "mobile-config-renderer", "offline-config-renderer", "integration-console-renderer",
    "security-console-renderer", "hod-dashboard-renderer", "principal-dashboard-renderer",
    "learner-portal-renderer", "benchmarking-engine-renderer", "risk-dashboard-renderer",
    "marketplace-hub-renderer", "version-control-renderer", "dependency-graph-renderer",
    "paper-balancer-renderer", "exposure-monitor-renderer", "response-analytics-renderer",
    "item-analysis-renderer", "qa-checklist-renderer", "classification-matrix-renderer",
    "collaboration-hub-renderer", "randomization-config-renderer", "intervention-engine-renderer",
    "comment-bank-renderer", "event-bus-console-renderer", "orchestration-log-renderer",
    "lifecycle-tracker-renderer", "evidence-portfolio-renderer", "intervention-planner-renderer",
    "growth-tracker-renderer", "template-editor-renderer", "document-generator-renderer",
    "print-queue-renderer", "search-console-renderer", "data-quality-dashboard-renderer",
    "disaster-recovery-renderer", "cbt-runtime-renderer"
  ];

  SELF_DEDICATED.forEach((key, i) => {
    if (DEDICATED_PROFILES[key]) return;
    const base = key.replace(/-renderer$/, "").replace(/-/g, " ");
    DEDICATED_PROFILES[key] = {
      icon: ["fa-cube", "fa-gears", "fa-chart-line", "fa-robot", "fa-shield", "fa-archive"][i % 6],
      layout: key.replace(/-renderer$/, ""),
      ops: [
        { id: "create", label: `Create ${base}`, icon: "fa-plus", tone: "save" },
        { id: "process", label: `Process ${base}`, icon: "fa-play", tone: "process" },
        { id: "approve", label: "Approve", icon: "fa-check" },
        { id: "report", label: "Report", icon: "fa-file-lines", tone: "view" }
      ],
      kpis: [{ id: "total", label: "Total Records" }, { id: "pending", label: "Pending" }, { id: "sla", label: "SLA %" }],
      workflow: ["Draft", "Review", "Approve", "Execute", "Complete", "Archive"],
      fields: [{ label: "Reference", name: "ref", context: base }, { label: "Status", name: "status", type: "select", options: ["Draft", "Active", "Archived"] }],
      columns: ["ID", "Reference", "Status", "Updated", "Actor"]
    };
  });

  /** Parent archetype → dedicated renderer key (FIX C master map). */
  const ARCHETYPE_TO_DEDICATED = {
    "command-centre": "command-centre-renderer",
    "policy-config": "policy-config-renderer",
    "curriculum-editor": "curriculum-editor-renderer",
    "framework-matrix": "framework-matrix-renderer",
    "achievement-bands": "achievement-bands-renderer",
    "governance-gates": "governance-gates-renderer",
    "approval-matrix": "approval-matrix-renderer",
    "operations-command": "operations-command-renderer",
    "audit-trail": "audit-trail-renderer",
    "integration-hub": "integration-hub-renderer",
    "registration-desk": "registration-desk-renderer",
    "planning-calendar": "planning-calendar-renderer",
    "schedule-grid": "schedule-grid-renderer",
    "seating-map": "seating-map-renderer",
    "invigilation-roster": "invigilation-roster-renderer",
    "administration-checklist": "administration-checklist-renderer",
    "artifact-factory": "artifact-factory-renderer",
    "paper-generation": "paper-generation-renderer",
    "item-repository": "item-repository-renderer",
    "assessment-repository": "assessment-repository-renderer",
    "scheme-builder": "scheme-builder-renderer",
    "notes-editor": "notes-editor-renderer",
    "resource-library": "resource-library-renderer",
    "assessment-type-homework": "homework-renderer",
    "assessment-type-assignment": "assignment-renderer",
    "assessment-type-project": "project-renderer",
    "assessment-type-practical": "practical-renderer",
    "assessment-type-oral": "oral-renderer",
    "assessment-type-observation": "observation-renderer",
    "assessment-type-portfolio": "portfolio-renderer",
    "assessment-type-continuous": "continuous-renderer",
    "cbc-assessment-hub": "cbc-assessment-renderer",
    "competency-tracker": "competency-tracker-renderer",
    "attendance-roster": "attendance-roster-renderer",
    "script-inventory": "script-inventory-renderer",
    "security-monitor": "security-monitor-renderer",
    "mark-capture": "mark-capture-renderer",
    "marking-queue": "marking-queue-renderer",
    "moderation-queue": "moderation-queue-renderer",
    "verification-checklist": "verification-checklist-renderer",
    "results-engine": "results-engine-renderer",
    "gradebook-matrix": "gradebook-matrix-renderer",
    "ranking-engine": "ranking-engine-renderer",
    "position-engine": "position-engine-renderer",
    "report-builder": "report-builder-renderer",
    "transcript-builder": "transcript-builder-renderer",
    "promotion-decisions": "promotion-decisions-renderer",
    "graduation-decisions": "graduation-decisions-renderer",
    "certificate-generator": "certificate-generator-renderer",
    "awards-registry": "awards-registry-renderer",
    "appeals-queue": "appeals-queue-renderer",
    "comm-hub": "comm-hub-renderer",
    "analytics-dashboard": "analytics-dashboard-renderer",
    "cbc-analytics": "cbc-analytics-renderer",
    "competency-analytics": "competency-analytics-renderer",
    "institutional-analytics": "institutional-analytics-renderer",
    "rollup-analytics": "rollup-analytics-renderer",
    "ai-assistant": "ai-assistant-renderer",
    "ai-paper-assist": "ai-paper-assist-renderer",
    "ai-marking-assist": "ai-marking-assist-renderer",
    "ai-moderation-assist": "ai-moderation-assist-renderer",
    "ai-predictor": "ai-predictor-renderer",
    "ai-risk-detector": "ai-risk-detector-renderer",
    "ai-comment-gen": "ai-comment-gen-renderer",
    "ai-report-gen": "ai-report-gen-renderer",
    "compliance-checklist": "compliance-checklist-renderer",
    "archive-browser": "archive-browser-renderer",
    "recovery-console": "recovery-console-renderer",
    "backup-console": "backup-console-renderer",
    "api-console": "api-console-renderer",
    "mobile-config": "mobile-config-renderer",
    "offline-config": "offline-config-renderer",
    "integration-console": "integration-console-renderer",
    "security-console": "security-console-renderer",
    "calendar-sync": "calendar-sync-renderer",
    "learner-profile": "learner-profile-renderer",
    "teacher-workbench": "teacher-workbench-renderer",
    "hod-dashboard": "hod-dashboard-renderer",
    "principal-dashboard": "principal-dashboard-renderer",
    "learner-portal": "learner-portal-renderer",
    "benchmarking-engine": "benchmarking-engine-renderer",
    "risk-dashboard": "risk-dashboard-renderer",
    "disaster-recovery": "disaster-recovery-renderer",
    "marketplace-hub": "marketplace-hub-renderer",
    "version-control": "version-control-renderer",
    "dependency-graph": "dependency-graph-renderer",
    "paper-balancer": "paper-balancer-renderer",
    "exposure-monitor": "exposure-monitor-renderer",
    "response-analytics": "response-analytics-renderer",
    "item-analysis": "item-analysis-renderer",
    "qa-checklist": "qa-checklist-renderer",
    "classification-matrix": "classification-matrix-renderer",
    "collaboration-hub": "collaboration-hub-renderer",
    "randomization-config": "randomization-config-renderer",
    "intervention-engine": "intervention-engine-renderer",
    "comment-bank": "comment-bank-renderer",
    "event-bus-console": "event-bus-console-renderer",
    "orchestration-log": "orchestration-log-renderer",
    "lifecycle-tracker": "lifecycle-tracker-renderer",
    "evidence-portfolio": "evidence-portfolio-renderer",
    "intervention-planner": "intervention-planner-renderer",
    "growth-tracker": "growth-tracker-renderer",
    "template-editor": "template-editor-renderer",
    "document-generator": "document-generator-renderer",
    "print-queue": "print-queue-renderer",
    "search-console": "search-console-renderer",
    "data-quality-dashboard": "data-quality-dashboard-renderer",
    "cbt-runtime": "cbt-runtime-renderer"
  };

  function buildDedicatedRenderer(rendererKey, profile) {
    return function dedicatedRenderer(spec, section) {
      const p = profile || DEDICATED_PROFILES[rendererKey] || DEDICATED_PROFILES["registration-desk-renderer"];
      const tab = spec.examTab || "module";
      const apiBase = `/api/exam-engine/${tab}`;
      const body = `<div class="imis-exam-dedicated imis-exam-dedicated--${escAttr(p.layout)}" data-renderer="${escAttr(rendererKey)}" data-api="${escAttr(apiBase)}">
        ${renderHeader(spec, section, p.icon)}
        ${renderKpiRow(p.kpis)}
        ${renderWorkflowPipeline(p.workflow)}
        ${renderOpsGrid(p.ops, p.layout)}
        <h4 class="imis-exam-dedicated-section-title">${esc(section)}</h4>
        ${renderFormFields(p.fields)}
        ${renderDataTable(p.columns, `Load ${spec.label} records from ${apiBase}`)}
        <div class="imis-exam-dedicated-audit-embed" id="auditStream-${escAttr(tab)}"></div>
      </div>`;
      const enriched = ENT()?.enrichSpec ? ENT().enrichSpec(spec) : spec;
      return ENT()?.renderEnterprisePanels
        ? ENT().renderEnterprisePanels(enriched, section, body)
        : body;
    };
  }

  const DEDICATED_RENDERERS = {};
  Object.keys(DEDICATED_PROFILES).forEach((key) => {
    DEDICATED_RENDERERS[key] = buildDedicatedRenderer(key, DEDICATED_PROFILES[key]);
  });

  function resolveDedicatedKey(archetype) {
    if (DEDICATED_RENDERERS[archetype]) return archetype;
    return ARCHETYPE_TO_DEDICATED[archetype] || null;
  }

  async function loadModuleKpis(root, tab, profile) {
    const base = apiBaseForTab(tab);
    try {
      const data = await apiFetch(`${base}/kpis${instQuery()}`);
      const kpis = data.kpis || {};
      const map = profile?.kpis || [];
      map.forEach((k) => {
        const el = root.querySelector(`[data-kpi-id="${k.id}"] .imis-exam-kpi-card__value`);
        if (!el) return;
        const val = kpis[k.id] ?? kpis.by_status?.[k.label] ?? kpis.total ?? "—";
        el.textContent = String(val ?? "—");
      });
      if (map[0] && kpis.total != null) {
        const el0 = root.querySelector(`[data-kpi-id="${map[0].id}"] .imis-exam-kpi-card__value`);
        if (el0 && el0.textContent === "—") el0.textContent = String(kpis.total);
      }
      if (map[1] && kpis.pending != null) {
        const el1 = root.querySelector(`[data-kpi-id="${map[1].id}"] .imis-exam-kpi-card__value`);
        if (el1) el1.textContent = String(kpis.pending);
      }
      if (map[2] && kpis.approved != null) {
        const el2 = root.querySelector(`[data-kpi-id="${map[2].id}"] .imis-exam-kpi-card__value`);
        if (el2) el2.textContent = String(kpis.approved);
      }
    } catch (_) { /* KPIs optional on first load */ }
  }

  async function loadModuleTable(root, tab, columns) {
    const base = apiBaseForTab(tab);
    const tbody = root.querySelector(".imis-exam-dedicated-table tbody");
    if (!tbody) return;
    try {
      const data = await apiFetch(`${base}/list${instQuery()}`);
      const items = data.items || [];
      if (!items.length) {
        tbody.innerHTML = `<tr><td colspan="${columns.length}" class="small-note">No records yet — use the form below to create one.</td></tr>`;
        return;
      }
      tbody.innerHTML = items.slice(0, 25).map((it) => {
        const cells = columns.map((col, idx) => {
          if (idx === 0) return `<td>${esc(it.title || it.id)}</td>`;
          if (col.toLowerCase().includes("status")) return `<td>${esc(it.status || "Draft")}</td>`;
          if (col.toLowerCase().includes("grade")) return `<td>${esc(it.grade || "—")}</td>`;
          if (col.toLowerCase().includes("learner") || col === "Title") return `<td>${esc(it.title || "—")}</td>`;
          return `<td class="small-note">${esc(it.description || it.learning_area || "—")}</td>`;
        }).join("");
        return `<tr data-record-id="${escAttr(it.id)}">${cells}<td><button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-record-approve="${escAttr(it.id)}">Approve</button> <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-record-archive="${escAttr(it.id)}">Archive</button></td></tr>`;
      }).join("");
      tbody.querySelectorAll("[data-record-approve]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = btn.getAttribute("data-record-approve");
          try {
            await apiFetch(`${base}/${id}/approve${instQuery()}`, { method: "POST", body: "{}" });
            await loadModuleTable(root, tab, columns);
            await loadModuleKpis(root, tab, DEDICATED_PROFILES[root.querySelector("[data-renderer]")?.getAttribute("data-renderer")] || { kpis: [] });
            ENT()?.publishModuleEvent?.({ examTab: tab }, "RECORD_APPROVED", { id, module: tab });
          } catch (err) { alert(err.message || "Approve failed."); }
        });
      });
      tbody.querySelectorAll("[data-record-archive]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = btn.getAttribute("data-record-archive");
          try {
            await apiFetch(`${base}/${id}/archive${instQuery()}`, { method: "POST", body: "{}" });
            await loadModuleTable(root, tab, columns);
            await loadModuleKpis(root, tab, {});
          } catch (err) { alert(err.message || "Archive failed."); }
        });
      });
    } catch (_) {
      tbody.innerHTML = `<tr><td colspan="${columns.length}" class="small-note">Unable to load records from ${esc(base)}</td></tr>`;
    }
  }

  async function loadAuditStream(host, tab) {
    if (!host) return;
    host.innerHTML = `<ul class="imis-exam-audit-command" id="examAuditCommandList"><li class="small-note">Loading audit stream…</li></ul>`;
    const q = instQuery();
    const sep = q ? `${q}&` : "?";
    try {
      const data = await apiFetch(`/api/exam-engine/audit${sep}limit=15&module=${encodeURIComponent(tab)}`);
      const rows = data.entries || [];
      const list = host.querySelector("#examAuditCommandList") || host;
      if (!rows.length) { list.innerHTML = "<li class='small-note'>No audit entries yet for this module.</li>"; return; }
      list.innerHTML = rows.slice(0, 15).map((e) => `<li><strong>${esc(e.action || e.mutation || "—")}</strong> · ${esc(e.actor || e.actor_user_id || "—")} · ${esc(e.at || e.created_at || "")}<br/><span class="small-note">${esc(e.entity || e.module || "")}</span></li>`).join("");
      if (global.IMIS_EXAM_ENGINE?.publishExamEvent) global.IMIS_EXAM_ENGINE.publishExamEvent("AUDIT_EVENT", { module: tab, count: rows.length });
    } catch (_) {
      host.innerHTML = "<p class='small-note'>Audit stream unavailable.</p>";
    }
  }

  function wireDedicatedRenderer(root, spec) {
    if (!root || root.dataset.dedicatedWired === "1") return;
    root.dataset.dedicatedWired = "1";
    const tab = spec.examTab || "module";
    const base = apiBaseForTab(tab);
    const profileKey = root.querySelector("[data-renderer]")?.getAttribute("data-renderer");
    const profile = DEDICATED_PROFILES[profileKey] || {};

    root.querySelectorAll("[data-dedicated-op]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const op = btn.getAttribute("data-dedicated-op");
        const lifecycleOps = { approve: "approve", archive: "archive", publish: "approve", "submit-approval": "approve", recover: "restore" };
        if (lifecycleOps[op]) {
          const firstRow = root.querySelector("[data-record-id]");
          const id = firstRow?.getAttribute("data-record-id");
          if (!id) { alert("Create a record first, then run this action."); return; }
          try {
            await apiFetch(`${base}/${id}/${lifecycleOps[op]}${instQuery()}`, { method: "POST", body: "{}" });
            await loadModuleTable(root, tab, profile.columns || []);
            await loadModuleKpis(root, tab, profile);
          } catch (err) { alert(err.message || "Action failed."); }
        } else if (op === "browse" || op === "search" || op === "load-rooms" || op === "load-staff") {
          await loadModuleTable(root, tab, profile.columns || []);
        } else {
          ENT()?.publishModuleEvent?.(spec, "DEDICATED_OP_CLICKED", { op });
          global.IMIS_EXAM_ENGINE?.publishExamEvent?.("DEDICATED_OP_CLICKED", { op, module: tab });
        }
      });
    });

    const form = root.querySelector(".imis-exam-dedicated-form");
    if (form) {
      form.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const fd = new FormData(form);
        const body = Object.fromEntries(fd.entries());
        try {
          await apiFetch(`${base}${instQuery()}`, { method: "POST", body: JSON.stringify(body) });
          form.reset();
          await loadModuleTable(root, tab, profile.columns || []);
          await loadModuleKpis(root, tab, profile);
          ENT()?.publishModuleEvent?.(spec, "RECORD_CREATED", { module: tab });
          if (typeof global.resetDataTable === "function") global.resetDataTable("Record saved.");
        } catch (err) { alert(err.message || "Save failed."); }
      });
    }

    const auditHost = root.querySelector(`#auditStream-${tab}`) || root.querySelector(".imis-exam-dedicated-audit-embed");
    if (auditHost) void loadAuditStream(auditHost, tab);

    void loadModuleKpis(root, tab, profile);
    void loadModuleTable(root, tab, profile.columns || []);

    root.querySelectorAll("[data-engine-peer]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const peer = btn.getAttribute("data-engine-peer");
        const from = btn.getAttribute("data-peer-from");
        const parent = from === "academic" ? "system-cbc-editor" : "system-academic-engine";
        if (typeof global.openModule === "function") void global.openModule(parent, { examTab: peer });
      });
    });

    if (ENT()?.wireEnterprisePanels) ENT().wireEnterprisePanels(root, spec, { apiBase: base });
  }

  global.IMIS_EXAM_DEDICATED_RENDERERS = {
    version: REV,
    apiBaseForTab,
    instQuery,
    DEDICATED_PROFILES,
    DEDICATED_RENDERERS,
    ARCHETYPE_TO_DEDICATED,
    resolveDedicatedKey,
    buildDedicatedRenderer,
    wireDedicatedRenderer,
    count: Object.keys(DEDICATED_RENDERERS).length
  };
})(typeof window !== "undefined" ? window : globalThis);
