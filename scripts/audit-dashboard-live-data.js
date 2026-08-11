#!/usr/bin/env node
/**
 * DB-level audit of dashboard data sources (no HTTP auth required).
 * Usage: node scripts/audit-dashboard-live-data.js [institution_id]
 */
require('dotenv').config();
const { query } = require('../src/config/db');

const INST_ID = Number(process.argv[2] || 3);

async function count(sql, params = []) {
  const rows = await query(sql, params);
  return Number(rows[0]?.n || rows[0]?.cnt || 0);
}

(async () => {
  console.log(`\n=== Dashboard Data Source Audit — institution_id=${INST_ID} ===\n`);

  const checks = [
    {
      dashboard: 'MoE / TSC / Institution',
      label: 'Active learners',
      sql: `SELECT COUNT(*) n FROM learners WHERE institution_id=? AND status IN ('active','Active','enrolled')`,
      params: [INST_ID]
    },
    {
      dashboard: 'MoE / TSC / Institution',
      label: 'Grade/stream rows',
      sql: `SELECT COUNT(*) n FROM learners WHERE institution_id=? AND grade IS NOT NULL AND grade<>''`,
      params: [INST_ID]
    },
    {
      dashboard: 'MoE / TSC / Institution',
      label: 'BoM profiles',
      sql: `SELECT COUNT(*) n FROM bom_profiles WHERE institution_id=?`,
      params: [INST_ID]
    },
    {
      dashboard: 'MoE / TSC / Institution',
      label: 'PA profiles',
      sql: `SELECT COUNT(*) n FROM pa_profiles WHERE institution_id=?`,
      params: [INST_ID]
    },
    {
      dashboard: 'TSC / Institution',
      label: 'TSC teachers (users role teacher)',
      sql: `SELECT COUNT(*) n FROM users WHERE institution_id=? AND LOWER(role) LIKE '%teacher%' AND is_active=1`,
      params: [INST_ID]
    },
    {
      dashboard: 'TSC / Institution',
      label: 'Teachers with TSC number',
      sql: `SELECT COUNT(*) n FROM users u LEFT JOIN teacher_profiles tp ON tp.user_id=u.id
            WHERE u.institution_id=? AND u.is_active=1 AND TRIM(COALESCE(tp.tsc_number,''))<>''`,
      params: [INST_ID]
    },
    {
      dashboard: 'MoE / Institution',
      label: 'Learner attendance today',
      sql: `SELECT COUNT(*) n FROM learner_daily_attendance WHERE institution_id=? AND attendance_date=CURDATE()`,
      params: [INST_ID]
    },
    {
      dashboard: 'MoE / Institution',
      label: 'Staff attendance today',
      sql: `SELECT COUNT(*) n FROM staff_daily_attendance WHERE institution_id=? AND attendance_date=CURDATE()`,
      params: [INST_ID]
    },
    {
      dashboard: 'MoE / Institution',
      label: 'Discipline records',
      sql: `SELECT COUNT(*) n FROM learner_discipline_records WHERE institution_id=?`,
      params: [INST_ID]
    },
    {
      dashboard: 'MoE / Institution',
      label: 'Institution assets',
      sql: `SELECT COUNT(*) n FROM institution_assets WHERE institution_id=?`,
      params: [INST_ID]
    },
    {
      dashboard: 'TSC / Institution',
      label: 'HR leave requests',
      sql: `SELECT COUNT(*) n FROM hr_leave_requests WHERE institution_id=?`,
      params: [INST_ID]
    },
    {
      dashboard: 'Institution / Finance',
      label: 'Fee payments',
      sql: `SELECT COUNT(*) n FROM fee_payments WHERE institution_id=?`,
      params: [INST_ID]
    },
    {
      dashboard: 'Institution / HR',
      label: 'Active staff users',
      sql: `SELECT COUNT(*) n FROM users WHERE institution_id=? AND is_active=1`,
      params: [INST_ID]
    },
    {
      dashboard: 'Institution',
      label: 'Merit lists',
      sql: `SELECT COUNT(*) n FROM exam_merit_lists WHERE institution_id=?`,
      params: [INST_ID]
    },
    {
      dashboard: 'Enterprise',
      label: 'Registered institutions (all)',
      sql: `SELECT COUNT(*) n FROM institutions WHERE is_active=1`,
      params: []
    }
  ];

  let live = 0;
  let empty = 0;
  for (const c of checks) {
    try {
      const n = await count(c.sql, c.params);
      const status = n > 0 ? 'OK  ' : 'WARN';
      if (n > 0) live++;
      else empty++;
      console.log(`${status} [${c.dashboard}] ${c.label}: ${n.toLocaleString()}`);
    } catch (e) {
      empty++;
      console.log(`FAIL [${c.dashboard}] ${c.label}: ${e.message}`);
    }
  }

  console.log(`\nSummary: ${live} sources with data, ${empty} empty/missing\n`);
  console.log('Note: BoM/PA empty is expected until profiles are registered in User Registration.');
  console.log('Attendance KPIs show — until LAM Daily Register is updated for today.\n');
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
