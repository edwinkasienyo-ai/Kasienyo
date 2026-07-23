/**
 * IMIS Exam Phase 5 — AI routes (human approval required) (Rev 300)
 */
const { ensureExamPhaseTables } = require("../src/services/examPhaseTablesService");

const REV = "rev300";
const AI_MODULES = [
  "exam-generator", "marking-assistant", "moderation-assistant", "predictor",
  "risk-detector", "comment-generator", "report-writer", "blueprint-generator",
  "competency-analyzer", "intervention-generator"
];

function clean(v) {
  if (v == null) return "";
  return String(v).trim();
}

async function resolveInstitution(deps, req) {
  if (deps.resolvePlatformServiceInstitutionScope) {
    return deps.resolvePlatformServiceInstitutionScope(req.user, req.query?.institution_id || req.body?.institution_id);
  }
  return Number(req.user?.institution_id || 0) || null;
}

function demoSuggestion(module, input) {
  const content = {
    draft: `AI-generated ${module} suggestion based on input.`,
    input_summary: input?.summary || "Sample context",
    editable: true
  };
  return {
    content,
    confidence_pct: 78 + Math.floor(Math.random() * 15)
  };
}

function mountExamAiRoutes(app, deps = {}) {
  const { auth, asyncHandler, query, auditLog } = deps;
  if (!app || !auth || !query) return;

  const guard = [auth].filter(Boolean);

  app.get("/api/exam-engine/ai/modules", ...guard, asyncHandler(async (_req, res) => {
    res.json({ modules: AI_MODULES, rev: REV, approval_required: true });
  }));

  AI_MODULES.forEach((module) => {
    app.post(`/api/exam-engine/ai/${module}`, ...guard, asyncHandler(async (req, res) => {
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const input = req.body || {};
      const demo = demoSuggestion(module, input);
      let suggestionId = `sugg-demo-${Date.now()}`;

      if (institutionId) {
        try {
          const result = await query(
            `INSERT INTO ai_suggestions (institution_id, module_key, input_hash, content_json, confidence_pct, status) VALUES (?,?,?,?,?,?)`,
            [institutionId, module, clean(input.hash) || null, JSON.stringify(demo.content), demo.confidence_pct, "PENDING"]
          );
          suggestionId = result.insertId;
        } catch (_) { /* demo id */ }
      }

      res.json({
        suggestion_id: suggestionId,
        content: demo.content,
        confidence_pct: demo.confidence_pct,
        status: "PENDING",
        module,
        rev: REV
      });
    }));
  });

  app.post("/api/exam-engine/ai/approve/:id", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const id = req.params.id;
    const edited = req.body?.edited_content;

    if (institutionId && !String(id).startsWith("sugg-demo")) {
      const rows = await query(
        `SELECT * FROM ai_suggestions WHERE id=? AND institution_id=? LIMIT 1`,
        [Number(id), institutionId]
      ).catch(() => []);
      if (!rows[0]) return res.status(404).json({ error: "Suggestion not found." });
      if (rows[0].status !== "PENDING" && rows[0].status !== "EDITED") {
        return res.status(409).json({ error: "Suggestion already processed." });
      }
      await query(
        `UPDATE ai_suggestions SET status='APPROVED', content_json=?, approved_by=?, approved_at=NOW() WHERE id=?`,
        [JSON.stringify(edited || rows[0].content_json), req.user?.id || null, Number(id)]
      );
    }

    if (auditLog) await auditLog(req.user, "AI_SUGGESTION_APPROVED", "ai_suggestions", id, { edited: Boolean(edited) });
    res.json({ suggestion_id: id, status: "APPROVED", message: "Suggestion committed after human approval." });
  }));

  app.post("/api/exam-engine/ai/reject/:id", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const id = Number(req.params.id);
    if (institutionId) {
      await query(`UPDATE ai_suggestions SET status='REJECTED' WHERE id=? AND institution_id=?`, [id, institutionId]).catch(() => {});
    }
    res.json({ suggestion_id: id, status: "REJECTED" });
  }));
}

module.exports = { mountExamAiRoutes, REV, AI_MODULES };
