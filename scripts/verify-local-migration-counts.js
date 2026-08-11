require("dotenv").config();
const mysql = require("mysql2/promise");
(async () => {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME
  });
  const [users] = await c.query("SELECT id, username, full_name, role FROM users ORDER BY id");
  const [counts] = await c.query(
    "SELECT table_name, table_rows FROM information_schema.tables WHERE table_schema=? ORDER BY table_name",
    [process.env.DB_NAME]
  );
  console.log("=== LOCAL VERIFICATION ===");
  console.log("users", users.length);
  console.log("institutions", counts.find((x) => (x.TABLE_NAME || x.table_name) === "institutions")?.TABLE_ROWS || 0);
  console.log("learners", counts.find((x) => (x.TABLE_NAME || x.table_name) === "learners")?.TABLE_ROWS || 0);
  console.log("exam_marks_records", counts.find((x) => (x.TABLE_NAME || x.table_name) === "exam_marks_records")?.TABLE_ROWS || 0);
  console.log("teacher_profiles", counts.find((x) => (x.TABLE_NAME || x.table_name) === "teacher_profiles")?.TABLE_ROWS || 0);
  console.log("tables", counts.length);
  const ssd = users.filter((u) => u.username === "952252" || String(u.full_name || "").includes("Sheeza"));
  console.log("SSD", JSON.stringify(ssd));
  await c.end();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
