#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const rawRows = await query(
    `SELECT COALESCE(NULLIF(TRIM(tp.category), ''), 'General') AS level,
            COALESCE(NULLIF(TRIM(tp.major_subject), ''), NULLIF(TRIM(tp.other_subject), ''), 'Unassigned') AS major_subject,
            COUNT(*) AS total,
            SUM(CASE WHEN LOWER(COALESCE(tp.gender,'')) = 'male' THEN 1 ELSE 0 END) AS male,
            SUM(CASE WHEN LOWER(COALESCE(tp.gender,'')) = 'female' THEN 1 ELSE 0 END) AS female
     FROM teacher_profiles tp
     WHERE (tp.is_deleted IS NULL OR tp.is_deleted = 0) AND tp.institution_id = 3
     GROUP BY COALESCE(NULLIF(TRIM(tp.category), ''), 'General')`
  );
  console.log(JSON.stringify(rawRows, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
