"use strict";

/**
 * Fetch recent activity_log row ids using an index-friendly query (no JOIN, no filesort on wide rows).
 * When institutionId is omitted, caps scan to recent days to avoid full-table sort memory errors.
 */
async function fetchRecentActivityLogIds(query, options = {}) {
  const limit = Math.min(Math.max(Number(options.limit || 200), 1), 2000);
  const institutionId = Number(options.institutionId || 0) || null;
  const actionIn = Array.isArray(options.actionIn) ? options.actionIn.filter(Boolean) : null;
  const orderBy = options.orderBy === "created_at" ? "created_at DESC, id DESC" : "id DESC";
  const extraWhere = String(options.extraWhere || "").trim();
  const params = [];

  let where = "WHERE 1=1";
  if (institutionId) {
    where += " AND institution_id = ?";
    params.push(institutionId);
  } else {
    where += " AND created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)";
    params.push(Math.max(1, Number(options.recentDays || 30)));
  }
  if (actionIn?.length) {
    where += ` AND action IN (${actionIn.map(() => "?").join(", ")})`;
    params.push(...actionIn);
  }
  if (extraWhere) {
    where += ` AND (${extraWhere})`;
    if (Array.isArray(options.extraParams)) {
      params.push(...options.extraParams);
    }
  }

  const rows = await query(
    `SELECT id FROM activity_logs ${where} ORDER BY ${orderBy} LIMIT ${limit}`,
    params
  );
  return rows.map((row) => Number(row.id)).filter((id) => id > 0);
}

/**
 * Load full activity_log rows (with optional JOINs) for a pre-resolved id list — no sort buffer needed.
 */
async function fetchActivityLogsByIds(query, ids, selectSql, fromJoinSql) {
  const idList = [...new Set((ids || []).map((id) => Number(id)).filter((id) => id > 0))];
  if (!idList.length) return [];
  const placeholders = idList.map(() => "?").join(", ");
  return query(
    `SELECT ${selectSql}
     ${fromJoinSql}
     WHERE a.id IN (${placeholders})
     ORDER BY a.id DESC`,
    idList
  );
}

module.exports = {
  fetchRecentActivityLogIds,
  fetchActivityLogsByIds
};
