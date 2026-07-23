/**
 * Dedicated workspace API routes for all exam/academic modules (rev252).
 */
const { MANIFEST, REV } = require("../config/exam-academic-module-manifest");
const { checkUpstreamPublished } = require("../config/exam-academic-phase-deps");
const { getWorkflowCatalog } = require("../config/exam-module-workflow-catalog");

const OP_STATUS_MAP = {
  create: "Draft",
  submit: "Pending Review",
  approve: "Approved",
  publish: "Published",
  validate: "Approved",
  moderate: "Under Review",
  verify: "Approved",
  process: "Completed",
  calculate: "Calculated",
  review: "Under Review",
  release: "Published",
  notify: "Published",
  distribute: "Active",
  close: "Completed",
  refresh: "Published",
  export: "Published",
  run: "Processing",
  execute: "Executed",
  monitor: "Active",
  scan: "Under Review",
  remediate: "Approved",
  certify: "Published",
  assign: "Active",
  escalate: "Under Review",
  test: "Under Review",
  deploy: "Published",
  rollback: "Recovered",
  schedule: "Scheduled",
  deliver: "Completed",
  allocate: "Active",
  track: "Active",
  intervene: "Under Review",
  save: "Draft",
  archive: "Archived"
};

function registerDedicatedModuleRoutes(app, deps, guard, writeGuard, storeApi = {}) {
  const { asyncHandler } = deps;
  const {
    readModuleStore,
    writeModuleStore,
    computeKpis,
    seedItem,
    appendAudit,
    resolveInstitution,
    normalizeModule,
    readFileAudit,
    nowIso,
    cleanValue,
    newId,
    publishModuleEvent
  } = storeApi;

  if (!readModuleStore || !writeModuleStore) {
    throw new Error("registerDedicatedModuleRoutes requires readModuleStore/writeModuleStore from exam-engine.");
  }

  const moduleIndex = new Map(MANIFEST.modules.map((m) => [m.examTab, m]));

  function apiBase(entry) {
    return `/api/${entry.engine}-engine/${normalizeModule(entry.examTab)}`;
  }

  async function readWorkspaceMeta(institutionId, entry, options = {}) {
    const modKey = normalizeModule(entry.examTab);
    let store = await readModuleStore(institutionId, modKey);
    let items = (store.items || []).filter((it) => it.status !== "Archived");
    if (!items.length && options.autoSeed !== false) {
      try {
        const { buildSubmoduleDemoPayload } = require("../src/services/cbcCurriculumCatalogService");
        const demo = buildSubmoduleDemoPayload(entry.examTab, entry.engine, { institutionId });
        const item = seedItem(
          modKey,
          {
            institution_id: institutionId,
            title: demo.title || `Demo ${entry.label}`,
            status: demo.status || "Published",
            grade: demo.grade || "Grade 7",
            term: "Term 2",
            description: demo.description || demo.readable_summary || "",
            exam_types: demo.exam_types,
            metadata_counts: demo.metadata_counts,
            dashboard_widgets: demo.dashboard_widgets,
            metadata: { demo: true, tab: entry.examTab, engine: entry.engine, ...demo }
          },
          null
        );
        items = [item];
        store = { ...store, items: [item, ...(store.items || [])].slice(0, 200) };
        await writeModuleStore(institutionId, modKey, store);
      } catch (_) { /* optional demo seed */ }
    }
    const workflow_state =
      store.workflow_state ||
      (items[0]?.status && entry.workflowStates.includes(items[0].status) ? items[0].status : entry.workflowStates[0]);
    return { store, modKey, items, workflow_state };
  }

  function validateTransition(entry, from, to) {
    const states = entry.workflowStates;
    if (!states.includes(to)) return { ok: false, error: `Invalid workflow state: ${to}` };
    if (!states.includes(from)) return { ok: true, from: states[0], to };
    const fromIdx = states.indexOf(from);
    const toIdx = states.indexOf(to);
    if (toIdx < fromIdx && to !== "Archived" && to !== "Recovered") {
      return { ok: false, error: `Cannot transition backwards from ${from} to ${to}.` };
    }
    return { ok: true, from, to };
  }

  app.get(
    "/api/exam-engine/registry/manifest",
    ...guard,
    asyncHandler(async (_req, res) => {
      res.json(MANIFEST);
    })
  );

  MANIFEST.modules.forEach((entry) => {
    const modKey = normalizeModule(entry.examTab);
    const base = apiBase(entry);

    app.get(
      `${base}/workspace`,
      ...guard,
      asyncHandler(async (req, res) => {
        const institutionId = await resolveInstitution(deps, req);
        if (!institutionId) return res.status(400).json({ error: "Institution scope is required." });
        const { store, items, workflow_state } = await readWorkspaceMeta(institutionId, entry);
        const kpis = computeKpis(store.items || []);
        const audit_feed = readFileAudit
          ? await readFileAudit(institutionId, { module: modKey, limit: 15 })
          : [];
        res.json({
          rev: REV,
          module: modKey,
          examTab: entry.examTab,
          id: entry.id,
          label: entry.label,
          group: entry.group,
          phase: entry.phase,
          engine: entry.engine,
          workflow_state,
          workflowStates: entry.workflowStates,
          operations: entry.operations,
          productionTab: entry.productionTab,
          externalModule: entry.externalModule,
          kpis,
          items: items.slice(0, 50),
          total: (store.items || []).length,
          config: store.config || {},
          audit_feed,
          workflows: getWorkflowCatalog(entry.examTab, entry.group),
          storage: store.storage || "file"
        });
      })
    );

    app.get(
      `${base}/workflows`,
      ...guard,
      asyncHandler(async (_req, res) => {
        const catalog = getWorkflowCatalog(entry.examTab, entry.group);
        res.json(catalog);
      })
    );

    app.post(
      `${base}/workflow/transition`,
      ...writeGuard,
      asyncHandler(async (req, res) => {
        const institutionId = await resolveInstitution(deps, req);
        if (!institutionId) return res.status(400).json({ error: "Institution scope is required." });
        const to = cleanValue(req.body?.to || req.body?.state);
        if (!to) return res.status(400).json({ error: "Target state (to) is required." });
        const { store, workflow_state } = await readWorkspaceMeta(institutionId, entry);
        const check = validateTransition(entry, workflow_state, to);
        if (!check.ok) return res.status(400).json({ error: check.error });
        store.workflow_state = to;
        store.workflow_updated_at = nowIso();
        await writeModuleStore(institutionId, modKey, store);
        await appendAudit(deps, req, "UPDATE", modKey, modKey, {
          module: modKey,
          mutation: "workflow_transition",
          old_value: { workflow_state },
          new_value: { workflow_state: to },
          workflow_status: to
        });
        if (publishModuleEvent && ["Published", "Approved", "Completed"].includes(to)) {
          await publishModuleEvent(deps, institutionId, entry.examTab, {
            action: "publish",
            toStatus: to,
            payload: { module: modKey },
            actor: req.user?.id
          });
        }
        res.json({ ok: true, module: modKey, from: workflow_state, to, workflow_state: to, rev: REV });
      })
    );

    app.post(
      `${base}/operations/:opId`,
      ...writeGuard,
      asyncHandler(async (req, res) => {
        const institutionId = await resolveInstitution(deps, req);
        if (!institutionId) return res.status(400).json({ error: "Institution scope is required." });
        const opId = cleanValue(req.params.opId);
        const op = entry.operations.find((o) => o.id === opId);
        if (!op) return res.status(404).json({ error: `Unknown operation: ${opId}` });
        const action = op.action || opId;
        if (["publish", "approve", "release", "deploy", "process", "calculate", "moderate", "verify"].includes(action)) {
          const depCheck = await checkUpstreamPublished(entry.examTab, readModuleStore, institutionId, normalizeModule);
          if (!depCheck.ok) {
            return res.status(409).json({
              error: "Upstream module dependency not satisfied.",
              blockers: depCheck.blockers,
              upstream: depCheck.upstream
            });
          }
        }
        const store = await readModuleStore(institutionId, modKey);
        let result = { action, opId, module: modKey };

        if (action === "create") {
          const item = seedItem(modKey, req.body || {}, req.user?.id || null);
          store.items = [item, ...(store.items || [])];
          result.item = item;
          result.message = "Record created.";
        } else {
          const targetId = cleanValue(req.body?.id || req.body?.record_id);
          const idx = targetId
            ? (store.items || []).findIndex((it) => it.id === targetId)
            : 0;
          if (idx >= 0 && store.items?.[idx]) {
            const prev = { ...store.items[idx] };
            const nextStatus = OP_STATUS_MAP[action] || prev.status;
            if (entry.workflowStates.includes(nextStatus)) {
              store.items[idx].status = nextStatus;
              store.items[idx].updated_at = nowIso();
              store.items[idx].updated_by = req.user?.id || null;
            }
            result.item = store.items[idx];
            result.message = `Operation '${op.label}' applied.`;
            await appendAudit(deps, req, "UPDATE", modKey, store.items[idx].id, {
              module: modKey,
              mutation: action,
              old_value: prev,
              new_value: store.items[idx],
              operation: opId
            });
          } else if (action !== "refresh" && action !== "export" && action !== "scan") {
            const item = seedItem(modKey, { title: `${entry.label} — ${op.label}`, status: OP_STATUS_MAP[action] || "Draft" }, req.user?.id || null);
            store.items = [item, ...(store.items || [])];
            result.item = item;
            result.message = `Operation '${op.label}' created new record.`;
          } else {
            result.message = `Operation '${op.label}' executed.`;
          }
          const wfStatus = OP_STATUS_MAP[action];
          if (wfStatus && entry.workflowStates.includes(wfStatus)) {
            store.workflow_state = wfStatus;
          }
        }

        await writeModuleStore(institutionId, modKey, store);
        if (action === "create") {
          await appendAudit(deps, req, "CREATE", modKey, result.item?.id, {
            module: modKey,
            mutation: "create",
            new_value: result.item,
            operation: opId
          });
        }
        const wfStatus = OP_STATUS_MAP[action];
        if (publishModuleEvent && wfStatus && ["Published", "Approved", "Completed", "Calculated"].includes(wfStatus)) {
          await publishModuleEvent(deps, institutionId, entry.examTab, {
            action,
            toStatus: wfStatus,
            payload: { operation: opId, record_id: result.item?.id },
            actor: req.user?.id
          });
        }
        res.json({ ok: true, rev: REV, ...result });
      })
    );

    app.post(
      `${base}/records/:recordId/transition`,
      ...writeGuard,
      asyncHandler(async (req, res) => {
        const institutionId = await resolveInstitution(deps, req);
        if (!institutionId) return res.status(400).json({ error: "Institution scope is required." });
        const to = cleanValue(req.body?.to || req.body?.status);
        if (!to) return res.status(400).json({ error: "Target state (to) is required." });
        const store = await readModuleStore(institutionId, modKey);
        const idx = (store.items || []).findIndex((it) => it.id === req.params.recordId);
        if (idx < 0) return res.status(404).json({ error: "Record not found." });
        const prev = { ...store.items[idx] };
        const check = validateTransition(entry, prev.status, to);
        if (!check.ok) return res.status(400).json({ error: check.error });
        if (to === "Published" || to === "Approved" || to === "Completed") {
          const depCheck = await checkUpstreamPublished(entry.examTab, readModuleStore, institutionId, normalizeModule);
          if (!depCheck.ok) {
            return res.status(409).json({ error: "Upstream dependency not satisfied.", blockers: depCheck.blockers });
          }
        }
        store.items[idx].status = to;
        store.items[idx].updated_at = nowIso();
        store.items[idx].updated_by = req.user?.id || null;
        store.workflow_state = to;
        await writeModuleStore(institutionId, modKey, store);
        await appendAudit(deps, req, "UPDATE", modKey, store.items[idx].id, {
          module: modKey,
          mutation: "record_transition",
          old_value: { status: prev.status },
          new_value: { status: to }
        });
        if (publishModuleEvent) {
          await publishModuleEvent(deps, institutionId, entry.examTab, {
            action: "publish",
            toStatus: to,
            payload: { record_id: store.items[idx].id },
            actor: req.user?.id
          });
        }
        res.json({ ok: true, item: store.items[idx], from: prev.status, to, rev: REV });
      })
    );

    app.post(
      `${base}/audit-log`,
      ...writeGuard,
      asyncHandler(async (req, res) => {
        const institutionId = await resolveInstitution(deps, req);
        await appendAudit(deps, req, "CREATE", modKey, "client_audit", {
          module: modKey,
          mutation: req.body?.action || "log",
          details: req.body
        });
        res.json({ ok: true });
      })
    );
  });

  return { moduleCount: moduleIndex.size, rev: REV };
}

module.exports = { registerDedicatedModuleRoutes, REV };
