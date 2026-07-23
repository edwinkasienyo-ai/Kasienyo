/**
 * IMIS Exam Phase 5 — Communication routes (Rev 300)
 */
const { ensureExamPhaseTables } = require("../src/services/examPhaseTablesService");

const REV = "rev300";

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

function mountExamCommRoutes(app, deps = {}) {
  const { auth, asyncHandler, query, auditLog } = deps;
  if (!app || !auth || !query) return;

  const guard = [auth].filter(Boolean);

  app.post("/api/exam-engine/comm/send", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const b = req.body || {};
    const channel = clean(b.channel) || "sms";
    const recipients = Array.isArray(b.recipients) ? b.recipients : [];
    const deliveries = [];

    for (const r of recipients) {
      const status = Math.random() > 0.1 ? "delivered" : "failed";
      let msgId = `msg-${Date.now()}-${deliveries.length}`;
      if (institutionId) {
        try {
          const result = await query(
            `INSERT INTO comm_messages (institution_id, channel, recipient_type, recipient_id, subject, body, delivery_status, delivery_json, sent_at) VALUES (?,?,?,?,?,?,?,?,NOW())`,
            [institutionId, channel, clean(r.type) || "parent", r.id || null, clean(b.subject), clean(b.body) || clean(r.message), status, JSON.stringify({ provider: "demo" })]
          );
          msgId = result.insertId;
        } catch (_) { /* demo */ }
      }
      deliveries.push({ message_id: msgId, recipient_id: r.id, status });
    }

    if (auditLog) await auditLog(req.user, "COMM_BULK_SEND", "comm_messages", channel, { count: deliveries.length });
    res.json({ channel, sent: deliveries.filter((d) => d.status === "delivered").length, failed: deliveries.filter((d) => d.status === "failed").length, deliveries, rev: REV });
  }));

  app.post("/api/exam-engine/comm/sms-results", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const batchId = clean(req.body?.batch_id);
    const preview = (req.body?.learners || [{ id: 1, name: "Amina W.", sms: "Dear parent, Amina scored 85% in Mathematics." }]).map((l) => ({
      learner_id: l.id,
      preview: l.sms || `Results for ${l.name}: Mean ${l.mean || "—"}%`
    }));
    if (req.body?.send) {
      const result = await query(
        `INSERT INTO comm_messages (institution_id, channel, subject, body, delivery_status, delivery_json) VALUES (?,?,?,?,?,?)`,
        [institutionId, "sms", `Results ${batchId}`, JSON.stringify(preview), "sent", JSON.stringify({ batch_id: batchId, count: preview.length })]
      ).catch(() => ({ insertId: null }));
      return res.json({ batch_id: batchId, preview, sent: preview.length, message_id: result.insertId, rev: REV });
    }
    res.json({ batch_id: batchId, preview, rev: REV });
  }));

  app.post("/api/exam-engine/comm/email-results", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const b = req.body || {};
    const deliveries = [{ email: "parent@example.com", status: "sent", bounce: false }];
    if (institutionId && b.send) {
      await query(
        `INSERT INTO comm_messages (institution_id, channel, subject, body, delivery_status, delivery_json, sent_at) VALUES (?,?,?,?,?,?,NOW())`,
        [institutionId, "email", clean(b.subject) || "Exam Results", clean(b.body), "sent", JSON.stringify({ attachments: b.attach_pdf ? 1 : 0, bounces: 0 })]
      ).catch(() => {});
    }
    res.json({ deliveries, attach_pdf: Boolean(b.attach_pdf), rev: REV });
  }));

  app.get("/api/exam-engine/comm/parent-portal/:learnerId", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const learnerId = Number(req.params.learnerId);
    const parentLearnerId = Number(req.user?.linked_learner_id || req.query?.scoped_learner_id || learnerId);

    if (parentLearnerId !== learnerId && req.user?.role === "PARENT") {
      return res.status(403).json({ error: "Parent portal: access restricted to own learner only." });
    }

    res.json({
      learner_id: learnerId,
      scoped: true,
      results: [{ subject: "Mathematics", marks: 85, grade: "A", term: "Term 2" }],
      report_card_url: null,
      rev: REV,
      institution_id: institutionId
    });
  }));

  app.get("/api/exam-engine/comm/delivery-report", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const demo = [
      { id: 1, channel: "sms", delivery_status: "delivered", sent_at: new Date().toISOString() },
      { id: 2, channel: "sms", delivery_status: "failed", sent_at: new Date().toISOString() }
    ];
    let items = demo;
    if (institutionId) {
      try {
        const rows = await query(`SELECT id, channel, delivery_status, sent_at FROM comm_messages WHERE institution_id=? ORDER BY created_at DESC LIMIT 50`, [institutionId]);
        if (rows.length) items = rows;
      } catch (_) { /* demo */ }
    }
    res.json({ items, rev: REV });
  }));
}

module.exports = { mountExamCommRoutes, REV };
