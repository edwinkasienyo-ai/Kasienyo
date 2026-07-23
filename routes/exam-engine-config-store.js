/**
 * Examination configuration — MySQL exam_config_sessions + file dual-write (rev253).
 */
const REV = "rev253";

async function tableReady(query) {
  if (!query) return false;
  try {
    const [rows] = await query(
      `SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'exam_config_sessions' LIMIT 1`
    );
    return Boolean(rows?.length);
  } catch (_) {
    return false;
  }
}

function createConfigStore(deps, fileApi) {
  const { query } = deps;
  const { readFoundation, writeFoundation, nowIso } = fileApi;

  async function readConfiguration(institutionId) {
    const fallback = readFoundation(institutionId, "configuration", { policy: {}, workflow_state: "draft" });
    if (!(await tableReady(query)) || !institutionId) return { ...fallback, storage: "file" };
    try {
      const [rows] = await query(
        `SELECT id, session_name, session_type, status, policy_json, published_at, created_at, updated_at
         FROM exam_config_sessions WHERE institution_id = ? ORDER BY id DESC LIMIT 1`,
        [institutionId]
      );
      const row = rows?.[0];
      if (!row) return { ...fallback, storage: "mysql_empty" };
      const policy = typeof row.policy_json === "string" ? JSON.parse(row.policy_json || "{}") : row.policy_json || {};
      return {
        policy: {
          ...policy,
          session_name: row.session_name || policy.session_name,
          session_type: row.session_type || policy.session_type
        },
        workflow_state: row.status || fallback.workflow_state,
        published_at: row.published_at,
        version: policy.version || 1,
        storage: "mysql",
        mysql_id: row.id
      };
    } catch (_) {
      return { ...fallback, storage: "file_fallback" };
    }
  }

  async function writeConfiguration(institutionId, data) {
    writeFoundation(institutionId, "configuration", data);
    if (!(await tableReady(query)) || !institutionId) return;
    const policy = data.policy || {};
    const sessionName = String(policy.session_name || policy.sessionName || "Institution exam policy").slice(0, 120);
    const sessionType = String(policy.session_type || policy.sessionType || "Summative").slice(0, 40);
    const status = String(data.workflow_state || "draft").slice(0, 40);
    try {
      const [existing] = await query(
        `SELECT id FROM exam_config_sessions WHERE institution_id = ? ORDER BY id DESC LIMIT 1`,
        [institutionId]
      );
      const policyJson = JSON.stringify({ ...policy, version: data.version || policy.version || 1 });
      if (existing?.[0]?.id) {
        await query(
          `UPDATE exam_config_sessions SET session_name = ?, session_type = ?, status = ?, policy_json = ?, published_at = ?, updated_at = NOW() WHERE id = ?`,
          [sessionName, sessionType, status, policyJson, data.published_at || null, existing[0].id]
        );
      } else {
        await query(
          `INSERT INTO exam_config_sessions (institution_id, session_name, session_type, status, policy_json, published_at) VALUES (?, ?, ?, ?, ?, ?)`,
          [institutionId, sessionName, sessionType, status, policyJson, data.published_at || null]
        );
      }
    } catch (_) {
      /* file store is authoritative fallback */
    }
  }

  return { REV, readConfiguration, writeConfiguration, tableReady };
}

module.exports = { createConfigStore, REV };
