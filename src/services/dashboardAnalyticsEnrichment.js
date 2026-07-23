"use strict";

function cleanValue(v) {
  return v == null ? "" : String(v).trim();
}

function toNum(v) {
  return Number(v || 0);
}

async function safeQuery(query, sql, params = []) {
  try {
    const rows = await query(sql, params);
    return Array.isArray(rows) ? rows : [];
  } catch (_) {
    return [];
  }
}

function inferStaffGenderFromId(idNumber = "") {
  const digits = String(idNumber || "").replace(/\D/g, "");
  if (digits.length < 7) return "unknown";
  const genderDigit = Number(digits.charAt(6));
  if (!Number.isFinite(genderDigit)) return "unknown";
  return genderDigit % 2 === 1 ? "male" : "female";
}

function flattenWeeklyHeatmap(weeklyHeatmap = {}) {
  const dayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const grades = weeklyHeatmap.grades || [];
  if (!grades.length) {
    return { labels: dayLabels.slice(0, 5), values: [0, 0, 0, 0, 0] };
  }
  const values = dayLabels.map((_, idx) => {
    let sum = 0;
    let count = 0;
    grades.forEach((row) => {
      const val = Number((row.cells || [])[idx] || 0);
      if (val > 0) {
        sum += val;
        count += 1;
      }
    });
    return count ? Math.round(sum / count) : 0;
  });
  return { labels: dayLabels, values };
}

function computePerformanceIndex(meanScore, attendancePct, coveragePct, disciplineOpen, totalLearners) {
  const mean = Number(meanScore || 0);
  const att = Number(attendancePct || 0);
  const cov = Number(coveragePct || 0);
  const discPenalty = totalLearners
    ? Math.min(15, Math.round((Number(disciplineOpen || 0) / totalLearners) * 100))
    : 0;
  if (!mean && !att && !cov) return null;
  return Math.round(mean * 0.45 + att * 0.35 + cov * 0.2 - discPenalty);
}

function meanGradeFromScore(score) {
  const n = Number(score);
  if (!Number.isFinite(n) || n <= 0) return "—";
  if (n >= 80) return "A";
  if (n >= 75) return "A-";
  if (n >= 70) return "B+";
  if (n >= 65) return "B";
  if (n >= 60) return "B-";
  if (n >= 55) return "C+";
  if (n >= 50) return "C";
  if (n >= 45) return "C-";
  if (n >= 40) return "D+";
  if (n >= 35) return "D";
  return "E";
}

async function buildAttendanceTrend(query, institutionId, days = 7) {
  const rows = await safeQuery(
    query,
    `SELECT DATE(attendance_date) AS day,
            ROUND(100 * SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 1) AS pct
     FROM attendance_records
     WHERE institution_id = ?
       AND attendance_type = 'Learner'
       AND attendance_date >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
     GROUP BY DATE(attendance_date)
     ORDER BY day`,
    [institutionId, Math.max(1, days - 1)]
  );
  const labels = rows.map((r) => String(r.day || "").slice(5) || "—");
  const values = rows.map((r) => toNum(r.pct));
  if (!labels.length) {
    const fallback = [];
    for (let i = days - 1; i >= 0; i -= 1) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      fallback.push({
        label: `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
        value: 0
      });
    }
    return {
      labels: fallback.map((r) => r.label),
      values: fallback.map((r) => r.value)
    };
  }
  return { labels, values };
}

async function buildDisciplineAnalytics(query, institutionId) {
  const [openRow] = await safeQuery(
    query,
    `SELECT COUNT(*) c FROM misconduct_records
     WHERE institution_id = ?
       AND (status IS NULL OR LOWER(status) NOT IN ('closed','resolved'))`,
    [institutionId]
  );
  const [resolvedRow] = await safeQuery(
    query,
    `SELECT COUNT(*) c FROM misconduct_records
     WHERE institution_id = ?
       AND LOWER(status) IN ('closed','resolved')`,
    [institutionId]
  );
  const typeRows = await safeQuery(
    query,
    `SELECT COALESCE(NULLIF(TRIM(incident_type), ''), 'Other') AS label, COUNT(*) AS total
     FROM misconduct_records
     WHERE institution_id = ?
     GROUP BY label
     ORDER BY total DESC
     LIMIT 8`,
    [institutionId]
  );
  const trendRows = await safeQuery(
    query,
    `SELECT DATE_FORMAT(created_at, '%Y-%m') AS label, COUNT(*) AS total
     FROM misconduct_records
     WHERE institution_id = ?
       AND created_at >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
     GROUP BY label
     ORDER BY label`,
    [institutionId]
  );
  return {
    disciplineOpen: toNum(openRow?.c),
    disciplineResolved: toNum(resolvedRow?.c),
    disciplineClosed: toNum(resolvedRow?.c),
    misconductByType: typeRows.map((r) => ({ type: r.label, label: r.label, count: toNum(r.total) })),
    disciplineLabels: trendRows.map((r) => r.label),
    disciplineTrend: trendRows.map((r) => toNum(r.total))
  };
}

async function buildTeachersByLearningArea(query, institutionId) {
  const rows = await safeQuery(
    query,
    `SELECT COALESCE(NULLIF(TRIM(learning_area), ''), NULLIF(TRIM(major_subject), ''), 'Unassigned') AS learning_area,
            COUNT(*) AS total
     FROM teacher_profiles
     WHERE institution_id = ?
     GROUP BY learning_area
     ORDER BY total DESC`,
    [institutionId]
  );
  return rows.map((r) => ({
    learning_area: r.learning_area,
    label: r.learning_area,
    total: toNum(r.total),
    count: toNum(r.total),
    value: toNum(r.total)
  }));
}

async function buildInstitutionSummaryStats(query, institutionId) {
  if (!institutionId) return {};
  const [
    pwdRows,
    supportPresentRows,
    classRows,
    streamRows,
    lessonsRows,
    pwdGenderRows
  ] = await Promise.all([
    safeQuery(
      query,
      `SELECT COUNT(*) c FROM learners
       WHERE institution_id = ?
         AND (
           LOWER(COALESCE(learner_condition, '')) IN ('yes', 'with disability')
           OR LOWER(COALESCE(special_needs, '')) NOT IN ('', 'none', 'no')
         )`,
      [institutionId]
    ),
    safeQuery(
      query,
      `SELECT COUNT(*) c FROM attendance_records
       WHERE institution_id = ?
         AND attendance_type IN ('Support Staff', 'Non-Teaching Staff')
         AND status = 'Present'
         AND DATE(attendance_date) = CURDATE()`,
      [institutionId]
    ),
    safeQuery(
      query,
      `SELECT COUNT(DISTINCT CONCAT(COALESCE(grade, ''), '|', COALESCE(stream, ''))) c
       FROM learners WHERE institution_id = ?`,
      [institutionId]
    ),
    safeQuery(
      query,
      `SELECT COUNT(DISTINCT stream) c FROM learners
       WHERE institution_id = ? AND TRIM(COALESCE(stream, '')) <> ''`,
      [institutionId]
    ),
    safeQuery(
      query,
      `SELECT COUNT(DISTINCT teacher_timetable_id) c FROM lesson_clock_events
       WHERE institution_id = ? AND lesson_date = CURDATE() AND event_type = 'clock_in'`,
      [institutionId]
    ),
    safeQuery(
      query,
      `SELECT gender, COUNT(*) total FROM learners
       WHERE institution_id = ?
         AND (
           LOWER(COALESCE(learner_condition, '')) IN ('yes', 'with disability')
           OR LOWER(COALESCE(special_needs, '')) NOT IN ('', 'none', 'no')
         )
       GROUP BY gender`,
      [institutionId]
    )
  ]);
  const pwdRow = pwdRows[0];
  const supportPresentRow = supportPresentRows[0];
  const classRow = classRows[0];
  const streamRow = streamRows[0];
  const lessonsRow = lessonsRows[0];
  let pwdMale = 0;
  let pwdFemale = 0;
  (Array.isArray(pwdGenderRows) ? pwdGenderRows : []).forEach((row) => {
    const g = cleanValue(row.gender).toLowerCase();
    const n = toNum(row.total);
    if (g === "male") pwdMale += n;
    else if (g === "female") pwdFemale += n;
  });
  return {
    totalPwd: toNum(pwdRow?.c),
    pwdMale,
    pwdFemale,
    totalSupportPresent: toNum(supportPresentRow?.c),
    totalClasses: toNum(classRow?.c),
    totalStreams: toNum(streamRow?.c),
    lessonsToday: toNum(lessonsRow?.c)
  };
}

async function buildInstitutionIntelMetrics(query, institutionId, filters = {}) {
  if (!institutionId) return {};
  const gradeFilter = cleanValue(filters.grade);
  const streamFilter = cleanValue(filters.stream);
  const markWhere = ["institution_id = ?"];
  const markParams = [institutionId];
  if (gradeFilter) {
    markWhere.push("grade = ?");
    markParams.push(gradeFilter);
  }
  if (streamFilter) {
    markWhere.push("stream = ?");
    markParams.push(streamFilter);
  }
  const markClause = markWhere.join(" AND ");

  const [
    summaryStats,
    discipline,
    teachersByLearningArea,
    attendanceTrend,
    attTodayRows,
    meanRows,
    finRows,
    budgetRows,
    cbcRows
  ] = await Promise.all([
    buildInstitutionSummaryStats(query, institutionId),
    buildDisciplineAnalytics(query, institutionId),
    buildTeachersByLearningArea(query, institutionId),
    buildAttendanceTrend(query, institutionId, 7),
    safeQuery(
      query,
      `SELECT ROUND(100 * SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 1) rate
       FROM attendance_records
       WHERE institution_id = ? AND attendance_type = 'Learner' AND DATE(attendance_date) = CURDATE()`,
      [institutionId]
    ),
    safeQuery(query, `SELECT ROUND(AVG(COALESCE(percentage, marks)), 1) mean_score FROM academic_marks WHERE ${markClause}`, markParams),
    safeQuery(
      query,
      `SELECT COALESCE(SUM(amount_paid), 0) fees,
              COALESCE(SUM(CASE WHEN payment_type LIKE '%capitation%' OR notes LIKE '%capitation%' THEN amount_paid ELSE 0 END), 0) capitation
       FROM finance_fee_payments WHERE institution_id = ?`,
      [institutionId]
    ),
    safeQuery(
      query,
      `SELECT capitation_received, fee_paid, grant_other, liabilities, outstanding_balance, available_balance
       FROM finance_session_sync WHERE institution_id = ? ORDER BY id DESC LIMIT 1`,
      [institutionId]
    ),
    safeQuery(
      query,
      `SELECT
         SUM(CASE WHEN avg_score >= 80 THEN 1 ELSE 0 END) exceeding,
         SUM(CASE WHEN avg_score >= 60 AND avg_score < 80 THEN 1 ELSE 0 END) meeting,
         SUM(CASE WHEN avg_score >= 40 AND avg_score < 60 THEN 1 ELSE 0 END) approaching,
         SUM(CASE WHEN avg_score < 40 THEN 1 ELSE 0 END) below_count
       FROM (
         SELECT learner_id, AVG(COALESCE(percentage, marks)) AS avg_score
         FROM academic_marks WHERE ${markClause}
         GROUP BY learner_id
       ) t`,
      markParams
    )
  ]);

  const attTodayRow = attTodayRows[0];
  const meanRow = meanRows[0];
  const finRow = finRows[0];
  const budgetRow = budgetRows[0];
  const cbcRow = cbcRows[0];

  const planRows = await safeQuery(
    query,
    `SELECT
       SUM(CASE WHEN status IN ('submitted','pending','approved') THEN 1 ELSE 0 END) submitted,
       SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) approved
     FROM lesson_plans WHERE institution_id = ?`,
    [institutionId]
  );
  const planRow = planRows[0];
  const lessonPlansSubmitted = toNum(planRow?.submitted);
  const lessonPlansApproved = toNum(planRow?.approved);
  const lessonCoveragePct = lessonPlansSubmitted
    ? Math.round((lessonPlansApproved / lessonPlansSubmitted) * 100)
    : 0;

  const capReceived = toNum(budgetRow?.capitation_received || finRow?.capitation);
  const feePaid = toNum(budgetRow?.fee_paid);
  const grantOther = toNum(budgetRow?.grant_other);
  const liabilities = toNum(budgetRow?.liabilities);
  const budgetTotal = capReceived + feePaid + grantOther;
  const budgetUtilPct = budgetTotal > 0 ? Math.round((liabilities / budgetTotal) * 100) : 0;

  const meanScore = meanRow?.mean_score != null ? toNum(meanRow.mean_score) : null;
  const attendanceRatePct = toNum(attTodayRow?.rate);
  const performanceIndex = computePerformanceIndex(
    meanScore,
    attendanceRatePct,
    lessonCoveragePct,
    discipline.disciplineOpen,
    0
  );

  const learnerCountRows = await safeQuery(
    query,
    `SELECT COUNT(*) c FROM learners WHERE institution_id = ?`,
    [institutionId]
  );
  const learnerCountRow = learnerCountRows[0];
  const totalLearners = toNum(learnerCountRow?.c);
  const perfIndex = computePerformanceIndex(
    meanScore,
    attendanceRatePct,
    lessonCoveragePct,
    discipline.disciplineOpen,
    totalLearners
  );

  return {
    ...summaryStats,
    ...discipline,
    teachersByLearningArea,
    attendanceLabels: attendanceTrend.labels,
    attendanceDaily: attendanceTrend.values,
    attendanceTrend,
    attendanceRatePct,
    meanScore: meanScore != null ? String(meanScore) : null,
    meanGrade: meanGradeFromScore(meanScore),
    lessonCoveragePct,
    lessonPlansSubmitted,
    lessonPlansApproved,
    lessonsToday: summaryStats.lessonsToday,
    capitationTotal: toNum(finRow?.capitation || capReceived),
    feesCollected: toNum(finRow?.fees),
    budgetUtilPct,
    performanceIndex: perfIndex != null ? String(perfIndex) : null,
    exceedingCount: toNum(cbcRow?.exceeding),
    meetingCount: toNum(cbcRow?.meeting),
    approachingCount: toNum(cbcRow?.approaching),
    belowCount: toNum(cbcRow?.below_count),
    classCount: summaryStats.totalClasses,
    streamCount: summaryStats.totalStreams,
    pwdLearners: summaryStats.totalPwd
  };
}

async function computeDashboardFingerprint(query, institutionId) {
  if (!institutionId) return "0";
  const [learnerRows, attRows, discRows, meanRows] = await Promise.all([
    safeQuery(query, `SELECT COUNT(*) c, MAX(updated_at) u FROM learners WHERE institution_id = ?`, [institutionId]),
    safeQuery(
      query,
      `SELECT COUNT(*) c, MAX(recorded_at) u FROM attendance_records
       WHERE institution_id = ? AND DATE(attendance_date) = CURDATE()`,
      [institutionId]
    ),
    safeQuery(
      query,
      `SELECT COUNT(*) c, MAX(created_at) u FROM misconduct_records WHERE institution_id = ?`,
      [institutionId]
    ),
    safeQuery(
      query,
      `SELECT COUNT(*) c, MAX(updated_at) u FROM academic_marks WHERE institution_id = ?`,
      [institutionId]
    )
  ]);
  const learnerRow = learnerRows[0];
  const attRow = attRows[0];
  const discRow = discRows[0];
  const meanRow = meanRows[0];
  return [
    toNum(learnerRow?.c),
    String(learnerRow?.u || ""),
    toNum(attRow?.c),
    String(attRow?.u || ""),
    toNum(discRow?.c),
    String(discRow?.u || ""),
    toNum(meanRow?.c),
    String(meanRow?.u || "")
  ].join("|");
}

module.exports = {
  buildInstitutionSummaryStats,
  buildInstitutionIntelMetrics,
  buildAttendanceTrend,
  buildDisciplineAnalytics,
  buildTeachersByLearningArea,
  flattenWeeklyHeatmap,
  computeDashboardFingerprint,
  meanGradeFromScore,
  computePerformanceIndex
};
