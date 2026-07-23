const { query } = require("../config/db");

async function getTableColumns(tableName) {
  const rows = await query(
    `SELECT COLUMN_NAME AS name
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [tableName]
  ).catch(() => []);
  return new Set(rows.map((r) => r.name));
}

async function filterRowByTableColumns(tableName, row) {
  const allowed = await getTableColumns(tableName);
  const filtered = {};
  Object.keys(row || {}).forEach((key) => {
    if (allowed.has(key)) filtered[key] = row[key];
  });
  return filtered;
}

module.exports = { getTableColumns, filterRowByTableColumns };
