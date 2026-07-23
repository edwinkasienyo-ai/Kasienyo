"use strict";

const {
  listTeachers,
  upsertTeacherRow,
  TEACHER_NAMES,
  seedDefaultAssignments,
  filterTeachersByLaGrade,
  timetableMatchesForLaGrade
} = require("../src/services/joelOminoTeachersRegistry");
const { syncJoelOminoResultDatabase, resolveJoelInstitutionId } = require("../src/services/joelOminoResultSyncService");
const { joelOminoBatchList } = require("../src/services/joelOminoBatchRegistry");
const { seedJoelOminoExamBatches } = require("../src/services/joelOminoBatchSeedService");
const { sqlMarkFilled } = require("../src/utils/examMarksSpecialCodes");

function mountJoelOminoExamRoutes(app, deps = {}) {
  const { auth, asyncHandler, query } = deps;
  if (!app || !auth || !query) return;

  async function institutionId(req) {
    const direct = Number(req.query?.institution_id || req.user?.institution_id || 0);
    if (direct) return direct;
    return resolveJoelInstitutionId(query);
  }

  app.get(
    "/api/exam-engine/joel-omino/teachers",
    auth,
    asyncHandler(async (req, res) => {
      const instId = await institutionId(req);
      if (!instId) return res.status(400).json({ error: "Institution required." });
      const teachers = await listTeachers(instId);
      res.json({ teachers, catalog: TEACHER_NAMES });
    })
  );

  app.get(
    "/api/exam-engine/joel-omino/teachers/match",
    auth,
    asyncHandler(async (req, res) => {
      const instId = await institutionId(req);
      if (!instId) return res.status(400).json({ error: "Institution required." });
      const subject = String(req.query?.subject || req.query?.learning_area || "").trim();
      const grade = String(req.query?.grade || "").trim();
      const stream = String(req.query?.stream || "").trim();
      const teachers = await listTeachers(instId);
      const saved = filterTeachersByLaGrade(teachers, { subject, grade });
      const timetable = timetableMatchesForLaGrade(subject, grade, stream).map((row) => ({
        teacher_code: row.teacher_code,
        teacher_name: TEACHER_NAMES[row.teacher_code] || `Teacher ${row.teacher_code}`,
        subject: row.subject,
        grade: row.grade,
        stream: row.stream,
        level: row.level
      }));
      res.json({ saved, timetable, catalog: TEACHER_NAMES });
    })
  );

  app.post(
    "/api/exam-engine/joel-omino/teachers",
    auth,
    asyncHandler(async (req, res) => {
      const instId = await institutionId(req);
      if (!instId) return res.status(400).json({ error: "Institution required." });
      const result = await upsertTeacherRow(instId, req.body || {});
      res.json({ message: "Teacher assignment saved.", ...result });
    })
  );

  app.post(
    "/api/exam-engine/joel-omino/teachers/seed",
    auth,
    asyncHandler(async (req, res) => {
      const instId = await institutionId(req);
      if (!instId) return res.status(400).json({ error: "Institution required." });
      const force = Boolean(req.body?.force);
      const result = await seedDefaultAssignments(instId, { force });
      res.json({
        message: result.seeded
          ? `Teachers register seeded from ${result.count} timetable assignment(s).`
          : result.message || "Register already populated — send force:true to rebuild.",
        ...result
      });
    })
  );

  app.get(
    "/api/exam-engine/joel-omino/batches",
    auth,
    asyncHandler(async (req, res) => {
      const instId = await institutionId(req);
      if (!instId) return res.status(400).json({ error: "Institution required." });
      const specs = joelOminoBatchList();
      const batchNumbers = specs.map((s) => s.batch_number);
      const placeholders = batchNumbers.map(() => "?").join(",");
      const dbRows = batchNumbers.length
        ? await query(
          `SELECT id, batch_number, status
           FROM exam_batch_numbers
           WHERE institution_id = ? AND batch_number IN (${placeholders})`,
          [instId, ...batchNumbers]
        ).catch(() => [])
        : [];
      const dbByNumber = new Map(dbRows.map((r) => [String(r.batch_number), r]));
      const dbIds = dbRows.map((r) => Number(r.id)).filter(Boolean);
      const markCounts = dbIds.length
        ? await query(
          `SELECT batch_id, COUNT(DISTINCT learner_id) AS n
           FROM exam_marks_records
           WHERE institution_id = ? AND batch_id IN (${dbIds.map(() => "?").join(",")})
             AND ${sqlMarkFilled()}
           GROUP BY batch_id`,
          [instId, ...dbIds]
        ).catch(() => [])
        : [];
      const markCountByBatchId = new Map(markCounts.map((r) => [Number(r.batch_id), Number(r.n || 0)]));
      const academicRows = await query(
        `SELECT exam_type, term, COUNT(DISTINCT am.learner_id) AS n
         FROM academic_marks am
         JOIN learners l ON l.id = am.learner_id AND l.institution_id = am.institution_id
         WHERE l.institution_id = ?
         GROUP BY exam_type, term`,
        [instId]
      ).catch(() => []);
      const academicCountByExamTerm = new Map(
        academicRows.map((r) => [`${String(r.exam_type || "")}|${String(r.term || "")}`, Number(r.n || 0)])
      );
      const batches = specs.map((spec) => {
        const dbRow = dbByNumber.get(spec.batch_number);
        const batchId = Number(dbRow?.id || 0) || null;
        let learnerCount = batchId ? Number(markCountByBatchId.get(batchId) || 0) : 0;
        if (!learnerCount && spec.has_marks) {
          learnerCount = Number(academicCountByExamTerm.get(`${spec.exam_type}|${spec.term}`) || 0);
        }
        return {
          ...spec,
          db_id: batchId,
          db_status: dbRow?.status || spec.status,
          learner_count: learnerCount,
          results_available: Boolean(spec.has_marks && (learnerCount > 0 || batchId))
        };
      });
      res.json({ batches, institution_id: instId });
    })
  );

  app.post(
    "/api/exam-engine/joel-omino/batches/seed",
    auth,
    asyncHandler(async (req, res) => {
      const instId = await institutionId(req);
      if (!instId) return res.status(400).json({ error: "Institution required." });
      const result = await seedJoelOminoExamBatches({ institution_id: instId, actor_user_id: req.user?.id || 1 });
      res.json({ message: "Joel Omino examination batches registered.", ...result });
    })
  );

  app.post(
    "/api/exam-engine/joel-omino/sync-results",
    auth,
    asyncHandler(async (req, res) => {
      const instId = await institutionId(req);
      if (!instId) return res.status(400).json({ error: "Institution required." });
      const result = await syncJoelOminoResultDatabase(query, instId, req.user?.id || 1);
      res.json(result);
    })
  );
}

module.exports = { mountJoelOminoExamRoutes };
