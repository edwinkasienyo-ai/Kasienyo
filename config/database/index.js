"use strict";

const { resolveDatabaseSchemaPath } = require("../paths");

module.exports = {
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASS || "",
  database: process.env.DB_NAME || "iims_school_system",
  connectionLimit: Number(process.env.DB_POOL_SIZE || 10),
  schemaPath: resolveDatabaseSchemaPath()
};
