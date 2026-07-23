/**
 * IMIS Exam Phase 2 — Planning CRUD routes (Rev 306)
 */
const crypto = require("crypto");
const { ensureExamPhaseTables } = require("../src/services/examPhaseTablesService");
const planSvc = require("../src/services/examPlanningSessionService");
const curriculumSvc = require("../src/services/examPlanningCurriculumService");
const { requireExamRole } = require("../src/utils/examRouteRoleGuard");

const REV = "rev306";

function requireRole(req, res, minLevel) {
  return requireExamRole(req, res, minLevel, REV);
}

function clean(v) {
  if (v == null) return "";
  return String(v).trim();
}

function newId() {
  return `rec-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
}

async function resolveInstitution(deps, req) {
  if (deps.resolvePlatformServiceInstitutionScope) {
    return deps.resolvePlatformServiceInstitutionScope(req.user, req.query?.institution_id || req.body?.institution_id);
  }
  return Number(req.user?.institution_id || 0) || null;
}

const DEMO_SESSIONS = [
  { id: 1, session_name: "End Term 2025/26 T2", session_type: "summative", status: "open", academic_year: "2025/26", term: "Term 2" },
  { id: 2, session_name: "CAT 3 G7 Maths", session_type: "formative", status: "planning", academic_year: "2025/26", term: "Term 2" }
];

const DEMO_REGISTRATIONS = [
  { id: 1, learner_name: "Amina Wanjiku", admission_number: "LRN2024001", grade: "Grade 7", stream: "North", status: "registered" },
  { id: 2, learner_name: "Brian Otieno", admission_number: "LRN2024002", grade: "Grade 7", stream: "South", status: "registered" }
];

async function listOrDemo(query, institutionId, table, demo, orderBy = "created_at DESC") {
  try {
    const rows = await query(
      `SELECT * FROM ${table} WHERE institution_id = ? ORDER BY ${orderBy} LIMIT 200`,
      [institutionId]
    );
    if (rows.length) return rows;
  } catch (_) { /* table may not exist yet */ }
  return demo;
}

function mountCurriculumRoutes(app, deps = {}) {
  const { auth, asyncHandler, query, auditLog } = deps;
  if (!app || !auth || !query) return;

  const guard = [auth].filter(Boolean);
  const alias = (primary, extra = []) => [primary, ...extra];

  alias("/api/exam-engine/planning/curriculum/levels", [
    "/api/exam-engine/curriculum-design/levels"
  ]).forEach((path) => {
    app.get(path, ...guard, asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      res.json({ ...curriculumSvc.getLevelsPayload(), rev: REV });
    }));
  });

  alias("/api/exam-engine/planning/curriculum/entries", [
    "/api/exam-engine/curriculum-design/entries"
  ]).forEach((path) => {
    app.get(path, ...guard, asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.json({ items: [], rev: REV });
      const items = await curriculumSvc.listEntries(query, institutionId, req.query || {});
      res.json({ items, total: items.length, rev: REV });
    }));
  });

  alias("/api/exam-engine/planning/curriculum/registered", [
    "/api/exam-engine/curriculum-design/registered"
  ]).forEach((path) => {
    app.get(path, ...guard, asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.json({ items: [], rev: REV });
      const items = await curriculumSvc.getRegisteredLearningAreas(
        query, institutionId, clean(req.query.grade), clean(req.query.level_key)
      );
      res.json({ items, rev: REV });
    }));
  });

  alias("/api/exam-engine/planning/curriculum/entries", [
    "/api/exam-engine/curriculum-design/entries"
  ]).forEach((path) => {
    app.post(path, ...guard, asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const entry = await curriculumSvc.saveEntry(query, institutionId, req.body || {}, req.user?.id);
      if (auditLog) await auditLog(req.user, "EXAM_CURRICULUM_CREATE", "cbc_curriculum_entries", entry.id, entry);
      res.status(201).json({ entry, message: "Curriculum entry saved.", rev: REV });
    }));
  });

  ["/api/exam-engine/planning/curriculum/entries/:id", "/api/exam-engine/curriculum-design/entries/:id"].forEach((path) => {
    app.put(path, ...guard, asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const entry = await curriculumSvc.saveEntry(query, institutionId, { ...req.body, id: req.params.id }, req.user?.id);
      res.json({ entry, message: "Curriculum entry updated.", rev: REV });
    }));
    app.delete(path, ...guard, asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      await curriculumSvc.deleteEntry(query, institutionId, Number(req.params.id));
      res.json({ message: "Curriculum entry deleted.", rev: REV });
    }));
  });

  alias("/api/exam-engine/planning/curriculum/import-catalog", [
    "/api/exam-engine/curriculum-design/import-catalog"
  ]).forEach((path) => {
    app.post(path, ...guard, asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const result = await curriculumSvc.importCatalog(query, institutionId, req.user?.id, Number(req.body?.limit || 800));
      res.json({ ...result, message: `Imported ${result.imported} curriculum rows.`, rev: REV });
    }));
  });

  ["/api/exam-engine/planning/curriculum/database/:id(\\d+)", "/api/exam-engine/curriculum-design/database/:id(\\d+)"].forEach((path) => {
    app.get(path, ...guard, asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(404).json({ error: "Institution scope required." });
      const entry = await curriculumSvc.getEntry(query, institutionId, Number(req.params.id));
      if (!entry) return res.status(404).json({ error: "Curriculum entry not found." });
      res.json({ entry, rev: REV });
    }));
  });

  alias("/api/exam-engine/planning/curriculum/database/sync-system", [
    "/api/exam-engine/curriculum-design/database/sync-system"
  ]).forEach((path) => {
    app.post(path, ...guard, asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const result = await curriculumSvc.syncSystemEntries(query, institutionId, req.user?.id);
      res.json({ ...result, message: `Synced ${result.imported} system curriculum row(s).`, rev: REV });
    }));
  });
}

function mountExamPlanningRoutes(app, deps = {}) {
  const { auth, asyncHandler, query, auditLog } = deps;
  if (!app || !auth || !query) return;

  const guard = [auth].filter(Boolean);

  app.get(
    "/api/exam-engine/sessions",
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) {
        return res.json({ items: DEMO_SESSIONS, rev: REV, demo: true });
      }
      const items = await planSvc.listSessions(query, institutionId, req.query);
      res.json({ items: items.length ? items : DEMO_SESSIONS, rev: REV, demo: !items.length });
    })
  );

  app.get(
    "/api/exam-engine/sessions/:id",
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const session = await planSvc.getSession(query, institutionId, Number(req.params.id));
      if (!session) return res.status(404).json({ error: "Session not found." });
      res.json({ session, rev: REV });
    })
  );

  app.post(
    "/api/exam-engine/sessions",
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const session = await planSvc.createSession(query, institutionId, req.body || {}, req.user?.id);
      if (auditLog) await auditLog(req.user, "EXAM_SESSION_CREATE", "exam_sessions", session.id, { session_name: session.session_name });
      res.status(201).json({ session, message: "Session created.", rev: REV });
    })
  );

  app.put(
    "/api/exam-engine/sessions/:id",
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const id = Number(req.params.id);
      const session = await planSvc.updateSession(query, institutionId, id, req.body || {});
      if (!session) return res.status(404).json({ error: "Session not found." });
      res.json({ session, message: "Session updated.", rev: REV });
    })
  );

  app.post(
    "/api/exam-engine/sessions/:id/status",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const id = Number(req.params.id);
      const target = clean(req.body?.status);
      const action = clean(req.body?.action).toLowerCase();
      let minRole = "moderate";
      if (["approved", "published"].includes(target.toLowerCase()) || action === "approve") minRole = "approve";
      if (["published", "active"].includes(target.toLowerCase()) || action === "publish") minRole = "approve";
      if (target.toLowerCase() === "closed" || action === "close") minRole = "final";
      if (!requireRole(req, res, minRole)) return;

      const statusTarget = target || (action === "approve" ? "Approved" : action === "publish" ? "Published" : action === "close" ? "Closed" : "");
      const result = await planSvc.transitionStatus(query, institutionId, id, statusTarget, req.user?.id);
      if (result.status) return res.status(result.status).json({ error: result.error, rev: REV });
      if (auditLog) await auditLog(req.user, "EXAM_SESSION_STATUS", "exam_sessions", id, { status: statusTarget });
      res.json({ ...result, rev: REV });
    })
  );

  app.delete(
    "/api/exam-engine/sessions/:id",
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "final")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      await planSvc.deleteSession(query, institutionId, Number(req.params.id));
      res.json({ message: "Session deleted.", rev: REV });
    })
  );

  app.get(
    "/api/exam-engine/registration",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const sessionId = Number(req.query.session_id || 0);
      let rows = institutionId
        ? await listOrDemo(query, institutionId, "exam_registrations", DEMO_REGISTRATIONS)
        : DEMO_REGISTRATIONS;
      if (sessionId) rows = rows.filter((r) => !r.session_id || Number(r.session_id) === sessionId);
      res.json({ items: rows, rev: REV });
    })
  );

  app.post(
    "/api/exam-engine/registration",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const b = req.body || {};
      const result = await query(
        `INSERT INTO exam_registrations (institution_id, session_id, learner_id, admission_number, learner_name, grade, stream, status, metadata_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          Number(b.session_id || 0),
          b.learner_id || null,
          clean(b.admission_number),
          clean(b.learner_name),
          clean(b.grade),
          clean(b.stream),
          clean(b.status) || "registered",
          b.metadata_json ? JSON.stringify(b.metadata_json) : null
        ]
      );
      res.status(201).json({ id: result.insertId });
    })
  );

  const roomCrud = "exam_rooms";
  app.get("/api/exam-engine/rooms", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const demo = [{ id: 1, room_code: "H1-R01", room_name: "Hall 1 Room 1", capacity: 40 }];
    const items = institutionId ? await listOrDemo(query, institutionId, roomCrud, demo) : demo;
    res.json({ items, rev: REV });
  }));

  app.post("/api/exam-engine/rooms", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const b = req.body || {};
    const result = await query(
      `INSERT INTO exam_rooms (institution_id, room_code, room_name, capacity, building, status) VALUES (?,?,?,?,?,?)`,
      [institutionId, clean(b.room_code), clean(b.room_name), Number(b.capacity || 0), clean(b.building), clean(b.status) || "active"]
    );
    res.status(201).json({ id: result.insertId });
  }));

  app.get("/api/exam-engine/seating", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const demo = [{ id: 1, seat_number: "A1", row_label: "A", room_id: 1, registration_id: 1 }];
    const items = institutionId ? await listOrDemo(query, institutionId, "exam_seating", demo) : demo;
    res.json({ items, rev: REV });
  }));

  app.post("/api/exam-engine/seating", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const b = req.body || {};
    const result = await query(
      `INSERT INTO exam_seating (institution_id, session_id, room_id, registration_id, seat_number, row_label) VALUES (?,?,?,?,?,?)`,
      [institutionId, Number(b.session_id), Number(b.room_id), b.registration_id || null, clean(b.seat_number), clean(b.row_label)]
    );
    res.status(201).json({ id: result.insertId });
  }));

  app.get("/api/exam-engine/invigilation", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const demo = [{ id: 1, staff_name: "Mr. Kamau", role: "chief_invigilator", duty_date: "2026-06-16" }];
    const items = institutionId ? await listOrDemo(query, institutionId, "exam_invigilators", demo) : demo;
    res.json({ items, rev: REV });
  }));

  app.post("/api/exam-engine/invigilation", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const b = req.body || {};
    const result = await query(
      `INSERT INTO exam_invigilators (institution_id, session_id, room_id, staff_id, staff_name, role, duty_date) VALUES (?,?,?,?,?,?,?)`,
      [institutionId, Number(b.session_id), b.room_id || null, b.staff_id || null, clean(b.staff_name), clean(b.role) || "invigilator", b.duty_date || null]
    );
    res.status(201).json({ id: result.insertId });
  }));

  app.get("/api/exam-engine/incidents", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const demo = [{ id: 1, incident_type: "malpractice", severity: "high", status: "open", description: "Suspected copying" }];
    const items = institutionId ? await listOrDemo(query, institutionId, "exam_incidents", demo) : demo;
    res.json({ items, rev: REV });
  }));

  app.post("/api/exam-engine/incidents", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const b = req.body || {};
    const result = await query(
      `INSERT INTO exam_incidents (institution_id, session_id, registration_id, incident_type, severity, description, status, reported_by) VALUES (?,?,?,?,?,?,?,?)`,
      [institutionId, b.session_id || null, b.registration_id || null, clean(b.incident_type), clean(b.severity) || "medium", clean(b.description), clean(b.status) || "open", req.user?.id || null]
    );
    res.status(201).json({ id: result.insertId, report_id: newId() });
  }));

  app.get("/api/exam-engine/calendar", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const demo = [
      { id: 1, event_title: "G7 Maths End Term", event_type: "exam", start_at: "2026-06-20T08:00:00", conflict_flag: 0 },
      { id: 2, event_title: "G8 Science CAT", event_type: "assessment", start_at: "2026-06-20T10:00:00", conflict_flag: 1 }
    ];
    const items = institutionId ? await listOrDemo(query, institutionId, "assessment_calendar_events", demo) : demo;
    res.json({ items, conflicts: items.filter((e) => e.conflict_flag), rev: REV });
  }));

  app.post("/api/exam-engine/calendar", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const b = req.body || {};
    const conflicts = await query(
      `SELECT id FROM assessment_calendar_events WHERE institution_id=? AND start_at BETWEEN DATE_SUB(?, INTERVAL 2 HOUR) AND DATE_ADD(?, INTERVAL 2 HOUR)`,
      [institutionId, b.start_at, b.start_at]
    ).catch(() => []);
    const result = await query(
      `INSERT INTO assessment_calendar_events (institution_id, event_title, event_type, start_at, end_at, grade, learning_area, conflict_flag, metadata_json) VALUES (?,?,?,?,?,?,?,?,?)`,
      [institutionId, clean(b.event_title), clean(b.event_type), b.start_at, b.end_at || null, clean(b.grade), clean(b.learning_area), conflicts.length ? 1 : 0, b.metadata_json ? JSON.stringify(b.metadata_json) : null]
    );
    res.status(201).json({ id: result.insertId, conflict: conflicts.length > 0 });
  }));

  const wfSvc = require("../src/services/examWorkflowPipelineService");
  app.get("/api/exam-engine/registration/learners", ...guard, asyncHandler(async (req, res) => {
    if (!requireRole(req, res, "view")) return;
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
    const grade = clean(req.query.grade);
    const stream = clean(req.query.stream);
    const rows = await wfSvc.fetchLearnersForGrade(query, institutionId, grade, stream);
    res.json({
      items: rows.map((r) => ({
        id: r.id,
        learner_id: r.id,
        full_name: r.full_name,
        learner_name: r.full_name,
        admission_number: r.admission_number,
        grade: r.grade || r.form_name,
        stream: r.stream
      })),
      rev: REV
    });
  }));

  /* ——— Exam Planning: Curriculum engine — mounted via mountCurriculumRoutes in app.js ——— */
}

module.exports = { mountExamPlanningRoutes, mountCurriculumRoutes, REV };
