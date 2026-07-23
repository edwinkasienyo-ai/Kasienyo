/**
 * MySQL persistence for exam/academic module stores (rev252) — migration 008.
 */
const REV = "rev252";

async function tableExists(query, table) {
  try {
    const [rows] = await query(
      `SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ? LIMIT 1`,
      [table]
    );
    return Boolean(rows?.length);
  } catch (_) {
    return false;
  }
}

function engineTables(engine) {
  const prefix = engine === "academic" ? "acad" : "exam";
  return {
    registry: `${prefix}_module_registry`,
    items: `${prefix}_module_items`,
    audit: `${prefix}_module_audit`
  };
}

function resolveEngine(moduleKey, manifest) {
  if (manifest?.byExamTab?.[moduleKey]?.engine) return manifest.byExamTab[moduleKey].engine;
  if (moduleKey.startsWith("academic-") || ["learning-areas", "strands", "sub-strands", "competencies", "values", "pcis", "curriculum-coverage", "curriculum-management", "schemes-of-work", "lesson-plans"].includes(moduleKey)) {
    return "academic";
  }
  return "exam";
}

function createMysqlStore(deps, fileStore, manifest) {
  const { query } = deps;

  async function isEnabled() {
    if (!query) return false;
    return tableExists(query, "exam_module_items");
  }

  async function readModuleStore(institutionId, moduleKey) {
    const mod = String(moduleKey || "").trim();
    if (!(await isEnabled()) || !institutionId) {
      return fileStore.readModuleStore(institutionId, mod);
    }
    const engine = resolveEngine(mod, manifest);
    const tables = engineTables(engine);
    try {
      const regRows = await query(
        `SELECT workflow_state, config_json FROM ${tables.registry} WHERE institution_id = ? AND module_key = ? LIMIT 1`,
        [institutionId, mod]
      ).catch(() => []);
      const reg = regRows[0] || null;
      const rows = await query(
        `SELECT id, title, status, grade, metadata_json, created_by, updated_by, created_at, updated_at
         FROM ${tables.items} WHERE institution_id = ? AND module_key = ? ORDER BY updated_at DESC LIMIT 500`,
        [institutionId, mod]
      ).catch(() => []);
      const items = (rows || []).map((r) => ({
        id: r.id,
        module: mod,
        title: r.title,
        status: r.status || "Draft",
        grade: r.grade || "",
        metadata: typeof r.metadata_json === "string" ? JSON.parse(r.metadata_json || "{}") : r.metadata_json || {},
        created_by: r.created_by,
        updated_by: r.updated_by,
        created_at: r.created_at,
        updated_at: r.updated_at
      }));
      let config = {};
      if (reg?.config_json) {
        config = typeof reg.config_json === "string" ? JSON.parse(reg.config_json) : reg.config_json;
      }
      return {
        items,
        workflow_state: reg?.workflow_state || items[0]?.status || "Draft",
        config,
        storage: "mysql"
      };
    } catch (_) {
      return fileStore.readModuleStore(institutionId, mod);
    }
  }

  async function writeModuleStore(institutionId, moduleKey, store) {
    const mod = String(moduleKey || "").trim();
    fileStore.writeModuleStore(institutionId, mod, store);
    if (!(await isEnabled()) || !institutionId) return;
    const engine = resolveEngine(mod, manifest);
    const tables = engineTables(engine);
    try {
      await query(
        `INSERT INTO ${tables.registry} (institution_id, module_key, engine, workflow_state, config_json)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE workflow_state = VALUES(workflow_state), config_json = VALUES(config_json), updated_at = NOW()`,
        [
          institutionId,
          mod,
          engine,
          store.workflow_state || "Draft",
          JSON.stringify(store.config || {})
        ]
      );
      for (const item of store.items || []) {
        await query(
          `INSERT INTO ${tables.items}
            (id, institution_id, module_key, title, status, grade, metadata_json, created_by, updated_by, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, NOW()), NOW())
           ON DUPLICATE KEY UPDATE title = VALUES(title), status = VALUES(status), grade = VALUES(grade),
             metadata_json = VALUES(metadata_json), updated_by = VALUES(updated_by), updated_at = NOW()`,
          [
            item.id,
            institutionId,
            mod,
            item.title || `${mod} record`,
            item.status || "Draft",
            item.grade || null,
            JSON.stringify(item.metadata || {}),
            item.created_by || null,
            item.updated_by || null,
            item.created_at || null
          ]
        );
      }
    } catch (_) {
      /* file store already written */
    }
  }

  async function appendModuleAudit(institutionId, moduleKey, entry) {
    fileStore.appendFileAudit?.(institutionId, entry);
    if (!(await isEnabled()) || !institutionId) return;
    const engine = resolveEngine(moduleKey, manifest);
    const tables = engineTables(engine);
    try {
      await query(
        `INSERT INTO ${tables.audit} (institution_id, module_key, entity_id, action, mutation, actor_user_id, old_value_json, new_value_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          moduleKey,
          entry.entity_id || entry.entityId || null,
          entry.action || "UPDATE",
          entry.mutation || entry.action,
          entry.actor_user_id || null,
          entry.old_value ? JSON.stringify(entry.old_value) : null,
          entry.new_value ? JSON.stringify(entry.new_value) : JSON.stringify(entry.details || {})
        ]
      );
    } catch (_) { /* noop */ }
  }

  async function readFileAudit(institutionId, filters = {}) {
    const fileEntries = fileStore.readFileAudit(institutionId, filters);
    if (!(await isEnabled()) || !institutionId) return fileEntries;
    try {
      const mod = filters.module;
      const limit = Math.min(200, Number(filters.limit) || 50);
      let sql = `SELECT id, module_key AS module, entity_id, action, mutation, actor_user_id, old_value_json, new_value_json, created_at AS at
                 FROM exam_module_audit WHERE institution_id = ?`;
      const params = [institutionId];
      if (mod) {
        sql += ` AND module_key = ?`;
        params.push(mod);
      }
      sql += ` ORDER BY created_at DESC LIMIT ?`;
      params.push(limit);
      const rows = await query(sql, params).catch(() => []);
      const dbEntries = (rows || []).map((r) => ({
        ...r,
        actor: r.actor_user_id ? `User ${r.actor_user_id}` : "system"
      }));
      return [...dbEntries, ...fileEntries].slice(0, limit);
    } catch (_) {
      return fileEntries;
    }
  }

  return {
    REV,
    isEnabled,
    readModuleStore,
    writeModuleStore,
    appendModuleAudit,
    readFileAudit
  };
}

module.exports = { createMysqlStore, REV, engineTables, resolveEngine };
