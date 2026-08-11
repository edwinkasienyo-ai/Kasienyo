require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const r = await query(
    "SELECT id, batch_number, status, grade FROM exam_batch_numbers WHERE institution_id=4 ORDER BY id"
  );
  console.log(JSON.stringify(r, null, 2));
  process.exit(0);
})();
