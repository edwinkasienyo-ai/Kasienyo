/**
 * IMIS Governance Engine — BoM, Policy, Compliance, Risk, Audit, Inspection (rev253).
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const REV = "rev253";
const DATA_ROOT = path.join(__dirname, "..", "_governance");

const MODULE_DEFS = {
  bom: {
    label: "Board of Management",
    collections: {
      meetings: { states: ["Draft", "Scheduled", "In Session", "Minutes Approved", "Closed"] },
      resolutions: { states: ["Draft", "Under Review", "Approved", "Published", "Closed"] },
      attendance: { states: ["Draft", "Recorded", "Verified", "Approved"] }
    }
  },
  policy: {
    label: "Policy Management",
    collections: {
      policies: { states: ["Draft", "Under Review", "Approved", "Published", "Acknowledged"] }
    }
  },
  compliance: {
    label: "Compliance",
    collections: {
      scores: { states: ["Draft", "Calculated", "Reviewed", "Certified"] },
      violations: { states: ["Open", "Under Review", "Remediated", "Closed"] },
      remediation: { states: ["Draft", "In Progress", "Verified", "Closed"] }
    }
  },
  risk: {
    label: "Risk Register",
    collections: {
      register: { states: ["Identified", "Assessed", "Mitigating", "Accepted", "Closed"] },
      assessments: { states: ["Draft", "Scored", "Reviewed", "Approved"] },
      heatmap: { states: ["Draft", "Generated", "Reviewed", "Published"] }
    }
  },
  audit: {
    label: "Internal Audit",
    collections: {
      plans: { states: ["Draft", "Scheduled", "In Progress", "Completed"] },
      findings: { states: ["Draft", "Confirmed", "Action Required", "Closed"] },
      corrective_actions: { states: ["Draft", "Assigned", "In Progress", "Verified", "Closed"] }
    }
  },
  inspection: {
    label: "Quality Inspection",
    collections: {
      schedules: { states: ["Draft", "Scheduled", "In Progress", "Completed"] },
      findings: { states: ["Draft", "Reported", "Acknowledged", "Closed"] },
      improvement_plans: { states: ["Draft", "Approved", "In Progress", "Verified", "Closed"] }
    }
  }
};

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function readJson(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (_) {
    return fallback;
  }
}

function writeJson(file, data) {
  ensureDir(path.dirname(file));
  fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8");
}

function newId(prefix = "gov") {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
}

function nowIso() {
  return new Date().toISOString();
}

function cleanValue(v) {
  if (v == null) return "";
  return String(v).trim();
}

function scopeKey(institutionId, module, collection) {
  return path.join(DATA_ROOT, String(institutionId || "enterprise"), module, `${collection}.json`);
}

function readCollection(institutionId, module, collection) {
  return readJson(scopeKey(institutionId, module, collection), { items: [], workflow_state: null });
}

function writeCollection(institutionId, module, collection, store) {
  writeJson(scopeKey(institutionId, module, collection), store);
}

function auditFile(institutionId) {
  return path.join(DATA_ROOT, String(institutionId || "enterprise"), "_audit.json");
}

function appendFileAudit(institutionId, entry) {
  const file = auditFile(institutionId);
  const list = readJson(file, []);
  list.unshift(entry);
  writeJson(file, list.slice(0, 500));
}

function seedRecord(module, collection, body = {}, actor = null) {
  const title = cleanValue(body.title || body.name || body.subject) || `${module} ${collection}`;
  const def = MODULE_DEFS[module]?.collections?.[collection];
  const defaultState = def?.states?.[0] || "Draft";
  return {
    id: body.id || newId(`${module.slice(0, 3)}`),
    module,
    collection,
    title,
    status: cleanValue(body.status) || defaultState,
    description: cleanValue(body.description || body.notes || ""),
    metadata: body.metadata && typeof body.metadata === "object" ? body.metadata : {},
    created_at: nowIso(),
    updated_at: nowIso(),
    created_by: actor,
    updated_by: actor
  };
}

function validateTransition(states, from, to) {
  if (!states.includes(to)) return { ok: false, error: `Invalid state: ${to}` };
  if (!states.includes(from)) return { ok: true, from: states[0], to };
  const fromIdx = states.indexOf(from);
  const toIdx = states.indexOf(to);
  if (toIdx < fromIdx && to !== "Closed" && to !== "Archived") {
    return { ok: false, error: `Cannot transition backwards from ${from} to ${to}.` };
  }
  return { ok: true, from, to };
}

async function resolveInstitution(deps, req) {
  if (deps.resolvePlatformServiceInstitutionScope) {
    return deps.resolvePlatformServiceInstitutionScope(req.user, req.query?.institution_id || req.body?.institution_id);
  }
  return req.user?.institution_id || Number(req.query?.institution_id || req.body?.institution_id) || null;
}

async function appendAudit(deps, req, action, entity, entityId, details = {}) {
  const institutionId = await resolveInstitution(deps, req);
  const entry = {
    id: newId("aud"),
    action,
    entity,
    entity_id: entityId,
    module: details.module || "governance",
    mutation: details.mutation || action,
    actor_user_id: req.user?.id || null,
    actor_role: req.user?.role || null,
    institution_id: institutionId,
    at: nowIso(),
    details
  };
  if (institutionId) appendFileAudit(institutionId, entry);
  if (deps.auditLog) {
    await deps.auditLog(req.user, action, entity, entityId, {
      ...details,
      module: details.module || "governance-engine",
      ip_address: req.ip || req.headers["x-forwarded-for"] || null,
      path: req.originalUrl || req.url || null
    }).catch(() => {});
  }
  return entry;
}

function registerModuleRoutes(app, deps, moduleKey, def) {
  const { asyncHandler } = deps;
  const base = `/api/governance/${moduleKey}`;
  const collections = Object.keys(def.collections);

  const guard = [
    deps.auth,
    deps.enforceModuleAccess?.(deps.MODULE_KEYS?.DASHBOARD),
    deps.enforcePermission?.(deps.PERMISSIONS?.VIEW)
  ].filter(Boolean);

  const writeGuard = [
    deps.auth,
    deps.enforceModuleAccess?.(deps.MODULE_KEYS?.DASHBOARD),
    deps.enforcePermission?.(deps.PERMISSIONS?.CREATE)
  ].filter(Boolean);

  app.get(
    `${base}/health`,
    ...guard,
    asyncHandler(async (_req, res) => {
      res.json({
        rev: REV,
        module: moduleKey,
        label: def.label,
        collections,
        endpoints: collections.flatMap((c) => [
          `GET ${base}/${c}`,
          `POST ${base}/${c}`,
          `POST ${base}/${c}/:id/transition`
        ])
      });
    })
  );

  collections.forEach((collection) => {
    const states = def.collections[collection].states;
    const collPath = `${base}/${collection}`;

    app.get(
      collPath,
      ...guard,
      asyncHandler(async (req, res) => {
        const institutionId = await resolveInstitution(deps, req);
        if (!institutionId && moduleKey !== "policy") {
          return res.status(400).json({ error: "Institution scope is required." });
        }
        const store = readCollection(institutionId, moduleKey, collection);
        res.json({
          rev: REV,
          module: moduleKey,
          collection,
          workflowStates: states,
          workflow_state: store.workflow_state || states[0],
          items: (store.items || []).slice(0, 100),
          total: (store.items || []).length
        });
      })
    );

    app.post(
      collPath,
      ...writeGuard,
      asyncHandler(async (req, res) => {
        const institutionId = await resolveInstitution(deps, req);
        if (!institutionId && moduleKey !== "policy") {
          return res.status(400).json({ error: "Institution scope is required." });
        }
        const store = readCollection(institutionId, moduleKey, collection);
        const item = seedRecord(moduleKey, collection, req.body || {}, req.user?.id || null);
        store.items = [item, ...(store.items || [])];
        if (!store.workflow_state) store.workflow_state = states[0];
        writeCollection(institutionId, moduleKey, collection, store);
        await appendAudit(deps, req, "CREATE", `governance_${moduleKey}`, item.id, {
          module: moduleKey,
          collection,
          mutation: "create",
          new_value: item
        });
        res.status(201).json({ ok: true, item, rev: REV });
      })
    );

    app.post(
      `${collPath}/:id/transition`,
      ...writeGuard,
      asyncHandler(async (req, res) => {
        const institutionId = await resolveInstitution(deps, req);
        if (!institutionId && moduleKey !== "policy") {
          return res.status(400).json({ error: "Institution scope is required." });
        }
        const to = cleanValue(req.body?.to || req.body?.status);
        if (!to) return res.status(400).json({ error: "Target state (to) is required." });
        const store = readCollection(institutionId, moduleKey, collection);
        const idx = (store.items || []).findIndex((it) => it.id === req.params.id);
        if (idx < 0) return res.status(404).json({ error: "Record not found." });
        const prev = { ...store.items[idx] };
        const check = validateTransition(states, prev.status, to);
        if (!check.ok) return res.status(400).json({ error: check.error });
        store.items[idx].status = to;
        store.items[idx].updated_at = nowIso();
        store.items[idx].updated_by = req.user?.id || null;
        store.workflow_state = to;
        writeCollection(institutionId, moduleKey, collection, store);
        await appendAudit(deps, req, "UPDATE", `governance_${moduleKey}`, store.items[idx].id, {
          module: moduleKey,
          collection,
          mutation: "workflow_transition",
          old_value: { status: prev.status },
          new_value: { status: to },
          workflow_status: to
        });
        res.json({ ok: true, from: prev.status, to, item: store.items[idx], rev: REV });
      })
    );
  });

  if (moduleKey === "policy") {
    app.post(
      `${base}/policies/:id/acknowledge`,
      ...writeGuard,
      asyncHandler(async (req, res) => {
        const institutionId = await resolveInstitution(deps, req);
        const store = readCollection(institutionId, "policy", "policies");
        const idx = (store.items || []).findIndex((it) => it.id === req.params.id);
        if (idx < 0) return res.status(404).json({ error: "Policy not found." });
        const prev = store.items[idx].status;
        const check = validateTransition(def.collections.policies.states, prev, "Acknowledged");
        if (!check.ok) return res.status(400).json({ error: check.error });
        store.items[idx].status = "Acknowledged";
        store.items[idx].acknowledged_by = req.user?.id || null;
        store.items[idx].acknowledged_at = nowIso();
        writeCollection(institutionId, "policy", "policies", store);
        await appendAudit(deps, req, "UPDATE", "governance_policy", store.items[idx].id, {
          module: "policy",
          mutation: "acknowledge",
          old_value: { status: prev },
          new_value: { status: "Acknowledged" }
        });
        res.json({ ok: true, item: store.items[idx], rev: REV });
      })
    );
  }

  if (moduleKey === "compliance") {
    app.get(
      `${base}/score/summary`,
      ...guard,
      asyncHandler(async (req, res) => {
        const institutionId = await resolveInstitution(deps, req);
        if (!institutionId) return res.status(400).json({ error: "Institution scope is required." });
        const violations = readCollection(institutionId, "compliance", "violations").items || [];
        const open = violations.filter((v) => !["Remediated", "Closed"].includes(v.status)).length;
        const score = Math.max(0, 100 - open * 5);
        res.json({ rev: REV, compliance_score: score, open_violations: open, total_violations: violations.length });
      })
    );
  }

  if (moduleKey === "risk") {
    app.get(
      `${base}/heatmap/data`,
      ...guard,
      asyncHandler(async (req, res) => {
        const institutionId = await resolveInstitution(deps, req);
        if (!institutionId) return res.status(400).json({ error: "Institution scope is required." });
        const items = readCollection(institutionId, "risk", "register").items || [];
        const matrix = { low: 0, medium: 0, high: 0, critical: 0 };
        items.forEach((it) => {
          const level = cleanValue(it.metadata?.severity || "medium").toLowerCase();
          if (matrix[level] !== undefined) matrix[level] += 1;
          else matrix.medium += 1;
        });
        res.json({ rev: REV, heatmap: matrix, total: items.length });
      })
    );
  }
}

function mountGovernanceEngine(app, deps = {}) {
  if (!app || !deps.auth) return;
  Object.entries(MODULE_DEFS).forEach(([key, def]) => registerModuleRoutes(app, deps, key, def));

  app.get(
    "/api/governance/registry",
    deps.auth,
    deps.asyncHandler(async (_req, res) => {
      res.json({
        rev: REV,
        modules: Object.entries(MODULE_DEFS).map(([key, def]) => ({
          key,
          label: def.label,
          collections: Object.keys(def.collections),
          base: `/api/governance/${key}`
        }))
      });
    })
  );
}

module.exports = { mountGovernanceEngine, REV, MODULE_DEFS };
