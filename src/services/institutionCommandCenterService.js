"use strict";

const {
  buildInstitutionDashboardExtras
} = require("./dashboardSummaryExtras");
const {
  buildInstitutionIntelMetrics,
  buildInstitutionSummaryStats,
  buildDisciplineAnalytics,
  buildAttendanceTrend,
  meanGradeFromScore
} = require("./dashboardAnalyticsEnrichment");

function clean(v) {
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

async function fetchLearnerOverview(query, institutionId) {
  const [totalRow] = await safeQuery(
    query,
    `SELECT COUNT(*) AS total,
            SUM(CASE WHEN LOWER(COALESCE(gender,'')) = 'male' THEN 1 ELSE 0 END) AS male,
            SUM(CASE WHEN LOWER(COALESCE(gender,'')) = 'female' THEN 1 ELSE 0 END) AS female
     FROM learners WHERE institution_id = ?`,
    [institutionId]
  );
  const pwdRows = await safeQuery(
    query,
    `SELECT COALESCE(NULLIF(TRIM(disability_type), ''), 'Unspecified') AS category,
            COUNT(*) AS total
     FROM learners
     WHERE institution_id = ?
       AND (
         LOWER(COALESCE(learner_condition, '')) IN ('yes', 'with disability')
         OR LOWER(COALESCE(special_needs, '')) NOT IN ('', 'none', 'no')
         OR TRIM(COALESCE(disability_type, '')) <> ''
       )
     GROUP BY category
     ORDER BY total DESC`,
    [institutionId]
  );
  const pwdTotal = pwdRows.reduce((s, r) => s + toNum(r.total), 0);
  return {
    total: toNum(totalRow?.total),
    male: toNum(totalRow?.male),
    female: toNum(totalRow?.female),
    unrecordedGender: Math.max(0, toNum(totalRow?.total) - toNum(totalRow?.male) - toNum(totalRow?.female)),
    pwdTotal,
    pwdCategories: pwdRows.map((r) => ({ category: r.category, total: toNum(r.total) }))
  };
}

async function fetchStaffOverview(query, institutionId) {
  const [teacherRow] = await safeQuery(
    query,
    `SELECT COUNT(*) AS total FROM teacher_profiles WHERE institution_id = ?`,
    [institutionId]
  );
  const [supportRow] = await safeQuery(
    query,
    `SELECT COUNT(*) AS total FROM non_teaching_staff_profiles WHERE institution_id = ?`,
    [institutionId]
  );
  const [adminRow] = await safeQuery(
    query,
    `SELECT COUNT(*) AS total FROM non_teaching_staff_profiles
     WHERE institution_id = ?
       AND (
         LOWER(COALESCE(job_title, '')) LIKE '%admin%'
         OR LOWER(COALESCE(department, '')) LIKE '%admin%'
         OR LOWER(COALESCE(staff_category, '')) LIKE '%admin%'
       )`,
    [institutionId]
  );
  return {
    total: toNum(teacherRow?.total) + toNum(supportRow?.total),
    teaching: toNum(teacherRow?.total),
    support: toNum(supportRow?.total),
    administrative: toNum(adminRow?.total)
  };
}

async function fetchAttendanceCenter(query, institutionId) {
  const teacherRows = await safeQuery(
    query,
    `SELECT status, COUNT(*) AS total
     FROM attendance_records
     WHERE institution_id = ?
       AND attendance_type = 'Teacher'
       AND DATE(attendance_date) = CURDATE()
     GROUP BY status`,
    [institutionId]
  );
  const learnerRows = await safeQuery(
    query,
    `SELECT status, COUNT(*) AS total
     FROM attendance_records
     WHERE institution_id = ?
       AND attendance_type = 'Learner'
       AND DATE(attendance_date) = CURDATE()
     GROUP BY status`,
    [institutionId]
  );
  const mapStatus = (rows) => {
    const out = { present: 0, absent: 0, late: 0, onLeave: 0, sick: 0, excused: 0, suspended: 0, other: 0 };
    rows.forEach((r) => {
      const s = clean(r.status).toLowerCase();
      const n = toNum(r.total);
      if (s === "present") out.present += n;
      else if (s === "absent") out.absent += n;
      else if (s === "late") out.late += n;
      else if (s.includes("leave")) out.onLeave += n;
      else if (s.includes("sick")) out.sick += n;
      else if (s.includes("excus")) out.excused += n;
      else if (s.includes("suspend")) out.suspended += n;
      else out.other += n;
    });
    return out;
  };
  const teachers = mapStatus(teacherRows);
  const learners = mapStatus(learnerRows);

  const [teacherRateRow] = await safeQuery(
    query,
    `SELECT ROUND(100 * SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 1) AS rate
     FROM attendance_records
     WHERE institution_id = ? AND attendance_type = 'Teacher' AND DATE(attendance_date) = CURDATE()`,
    [institutionId]
  );
  const [learnerRateRow] = await safeQuery(
    query,
    `SELECT ROUND(100 * SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 1) AS rate
     FROM attendance_records
     WHERE institution_id = ? AND attendance_type = 'Learner' AND DATE(attendance_date) = CURDATE()`,
    [institutionId]
  );

  const [todayTrend, weekTrend, monthTrend] = await Promise.all([
    buildAttendanceTrend(query, institutionId, 1),
    buildAttendanceTrend(query, institutionId, 7),
    buildAttendanceTrend(query, institutionId, 30)
  ]);

  return {
    teachers,
    learners,
    teacherRate: teacherRateRow?.rate != null ? toNum(teacherRateRow.rate) : null,
    learnerRate: learnerRateRow?.rate != null ? toNum(learnerRateRow.rate) : null,
    trends: {
      today: todayTrend,
      week: weekTrend,
      month: monthTrend
    }
  };
}

async function fetchStreamPopulation(query, institutionId) {
  const rows = await safeQuery(
    query,
    `SELECT grade, stream,
            SUM(CASE WHEN LOWER(COALESCE(gender,'')) = 'male' THEN 1 ELSE 0 END) AS male,
            SUM(CASE WHEN LOWER(COALESCE(gender,'')) = 'female' THEN 1 ELSE 0 END) AS female,
            COUNT(*) AS total
     FROM learners
     WHERE institution_id = ?
       AND TRIM(COALESCE(stream, '')) <> ''
     GROUP BY grade, stream
     ORDER BY grade, stream`,
    [institutionId]
  );
  return rows.map((r) => ({
    grade: clean(r.grade) || "—",
    stream: clean(r.stream),
    male: toNum(r.male),
    female: toNum(r.female),
    total: toNum(r.total)
  }));
}

async function fetchPerformanceCenter(query, institutionId, filters = {}) {
  const extras = await buildInstitutionDashboardExtras(query, institutionId, filters);
  const meanScore = extras.overallMeanScore;
  const grades = extras.gradeExamPerformance?.grades || [];
  const scores = grades.map((g) => toNum(g.meanScore || g.currentMeanScore)).filter((n) => n > 0);
  const best = scores.length ? Math.max(...scores) : null;
  const lowest = scores.length ? Math.min(...scores) : null;

  const termRows = extras.performanceTrendByTerm || [];
  const current = termRows[termRows.length - 1];
  const previous = termRows.length > 1 ? termRows[termRows.length - 2] : null;
  let improvementPct = null;
  if (current && previous && toNum(previous.mean_score || previous.meanScore) > 0) {
    const cur = toNum(current.mean_score || current.meanScore);
    const prev = toNum(previous.mean_score || previous.meanScore);
    improvementPct = Math.round(((cur - prev) / prev) * 1000) / 10;
  }

  return {
    institutionMeanScore: meanScore,
    institutionMeanGrade: meanGradeFromScore(meanScore),
    bestGradeScore: best,
    lowestGradeScore: lowest,
    targetGrade: null,
    improvementPct,
    gradePerformance: grades.map((g, idx) => ({
      grade: g.grade,
      meanScore: g.meanScore || g.currentMeanScore,
      meanGrade: meanGradeFromScore(g.meanScore || g.currentMeanScore),
      rank: idx + 1
    })),
    streamPerformance: (extras.instMeanByStream || []).map((r, idx) => ({
      stream: r.label,
      meanScore: r.value,
      meanGrade: meanGradeFromScore(r.value),
      rank: idx + 1
    })),
    learningAreaPerformance: (extras.instMeanByLearningArea || []).map((r) => ({
      subject: r.label,
      meanScore: r.value,
      meanGrade: meanGradeFromScore(r.value)
    })),
    performanceTrend: termRows,
    performanceMatrix: extras.performanceMatrix,
    examTypes: extras.examTypes || []
  };
}

async function fetchDutyRoster(query, institutionId) {
  await safeQuery(
    query,
    `CREATE TABLE IF NOT EXISTS imis_teacher_duty_devotion (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      institution_id BIGINT UNSIGNED NOT NULL,
      duty_date DATE NOT NULL,
      teacher_on_duty VARCHAR(160) NOT NULL,
      teacher_devotion VARCHAR(160) NOT NULL,
      week_label VARCHAR(80) DEFAULT NULL,
      notes TEXT DEFAULT NULL,
      created_by BIGINT UNSIGNED DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      deleted_at DATETIME DEFAULT NULL,
      PRIMARY KEY (id),
      KEY idx_duty_inst_date (institution_id, duty_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
  );
  const rows = await safeQuery(
    query,
    `SELECT d.teacher_on_duty, d.teacher_devotion, d.week_label, d.notes,
            tp.phone, tp.email, tp.photo_url
     FROM imis_teacher_duty_devotion d
     LEFT JOIN teacher_profiles tp
       ON tp.institution_id = d.institution_id
      AND (tp.full_name = d.teacher_on_duty OR tp.full_name = d.teacher_devotion)
     WHERE d.institution_id = ? AND d.duty_date = CURDATE() AND d.deleted_at IS NULL
     ORDER BY d.id DESC LIMIT 5`,
    [institutionId]
  );
  return rows.map((r) => ({
    onDuty: {
      name: r.teacher_on_duty,
      role: "Teacher on Duty",
      station: r.week_label || "Institution",
      contact: r.phone || r.email || "",
      photo: r.photo_url || ""
    },
    devotion: {
      name: r.teacher_devotion,
      role: "Devotion Leader",
      station: r.week_label || "Assembly",
      contact: r.phone || r.email || "",
      photo: r.photo_url || ""
    },
    notes: r.notes || ""
  }));
}

async function fetchStaffAnalytics(query, institutionId) {
  const rows = await safeQuery(
    query,
    `SELECT tp.full_name AS name,
            COALESCE(NULLIF(TRIM(tp.learning_area), ''), tp.major_subject, 'Unassigned') AS learning_area,
            (SELECT COUNT(*) FROM lesson_plans lp
             WHERE lp.institution_id = tp.institution_id
               AND (lp.teacher_name = tp.full_name OR lp.created_by_user_id = CAST(tp.id AS CHAR))) AS lessons_allocated,
            (SELECT COUNT(*) FROM lesson_clock_events lce
             WHERE lce.institution_id = tp.institution_id
               AND lce.teacher_name = tp.full_name
               AND lce.lesson_date = CURDATE()
               AND lce.event_type = 'clock_in') AS lessons_taught
     FROM teacher_profiles tp
     WHERE tp.institution_id = ?
     ORDER BY tp.full_name
     LIMIT 100`,
    [institutionId]
  );
  return rows.map((r) => {
    const allocated = toNum(r.lessons_allocated);
    const taught = toNum(r.lessons_taught);
    const missed = Math.max(0, allocated - taught);
    const workload = allocated ? Math.round((taught / allocated) * 100) : 0;
    return {
      name: r.name,
      learningArea: r.learning_area,
      lessonsAllocated: allocated,
      lessonsTaught: taught,
      lessonsMissed: missed,
      workloadScore: workload,
      attendanceRate: null
    };
  });
}

async function fetchTimetableAnalytics(query, institutionId) {
  const [row] = await safeQuery(
    query,
    `SELECT
       COUNT(DISTINCT teacher_timetable_id) AS scheduled,
       SUM(CASE WHEN event_type = 'clock_in' THEN 1 ELSE 0 END) AS completed,
       SUM(CASE WHEN event_type = 'clock_out' THEN 1 ELSE 0 END) AS clock_outs
     FROM lesson_clock_events
     WHERE institution_id = ? AND lesson_date = CURDATE()`,
    [institutionId]
  );
  const scheduled = toNum(row?.scheduled);
  const completed = toNum(row?.completed);
  return {
    scheduledToday: scheduled,
    completedToday: completed,
    pendingToday: Math.max(0, scheduled - completed),
    missedToday: Math.max(0, scheduled - completed)
  };
}

async function fetchCbcAnalytics(query, institutionId) {
  const intel = await buildInstitutionIntelMetrics(query, institutionId);
  return {
    competenciesAssessed: toNum(intel.lessonPlansSubmitted),
    competenciesAchieved: toNum(intel.lessonPlansApproved),
    learnersNeedingSupport: toNum(intel.belowCount),
    projectsCompleted: toNum(intel.meetingCount) + toNum(intel.exceedingCount),
    projectsPending: toNum(intel.approachingCount),
    bands: {
      exceeding: toNum(intel.exceedingCount),
      meeting: toNum(intel.meetingCount),
      approaching: toNum(intel.approachingCount),
      below: toNum(intel.belowCount)
    }
  };
}

async function fetchInclusionAnalytics(query, institutionId) {
  const categoryRows = await safeQuery(
    query,
    `SELECT COALESCE(NULLIF(TRIM(disability_type), ''), 'Unspecified') AS category, COUNT(*) AS total
     FROM learners
     WHERE institution_id = ?
       AND (
         LOWER(COALESCE(learner_condition, '')) IN ('yes', 'with disability')
         OR TRIM(COALESCE(disability_type, '')) <> ''
       )
     GROUP BY category`,
    [institutionId]
  );
  const genderRows = await safeQuery(
    query,
    `SELECT gender, COUNT(*) AS total
     FROM learners
     WHERE institution_id = ?
       AND (
         LOWER(COALESCE(learner_condition, '')) IN ('yes', 'with disability')
         OR TRIM(COALESCE(disability_type, '')) <> ''
       )
     GROUP BY gender`,
    [institutionId]
  );
  const gradeRows = await safeQuery(
    query,
    `SELECT grade, COUNT(*) AS total
     FROM learners
     WHERE institution_id = ?
       AND (
         LOWER(COALESCE(learner_condition, '')) IN ('yes', 'with disability')
         OR TRIM(COALESCE(disability_type, '')) <> ''
       )
     GROUP BY grade
     ORDER BY grade`,
    [institutionId]
  );
  return {
    categories: categoryRows.map((r) => ({ category: r.category, total: toNum(r.total) })),
    gender: genderRows.map((r) => ({ gender: r.gender || "—", total: toNum(r.total) })),
    grades: gradeRows.map((r) => ({ grade: r.grade || "—", total: toNum(r.total) })),
    supportServices: []
  };
}

async function fetchEvents(query, institutionId) {
  const rows = await safeQuery(
    query,
    `SELECT event_title, event_type, start_at, end_at, grade, learning_area
     FROM assessment_calendar_events
     WHERE institution_id = ?
       AND start_at >= CURDATE()
     ORDER BY start_at ASC
     LIMIT 20`,
    [institutionId]
  );
  return rows.map((r) => ({
    title: r.event_title,
    type: r.event_type || "Event",
    start: r.start_at,
    end: r.end_at,
    grade: r.grade || "",
    learningArea: r.learning_area || ""
  }));
}

async function fetchAlerts(query, institutionId) {
  const [pendingAdm] = await safeQuery(
    query,
    `SELECT COUNT(*) AS c FROM online_admission_requests
     WHERE institution_id = ? AND LOWER(COALESCE(status,'')) IN ('pending','submitted','review')`,
    [institutionId]
  );
  const [missingMarks] = await safeQuery(
    query,
    `SELECT COUNT(DISTINCT l.id) AS c
     FROM learners l
     LEFT JOIN academic_marks m ON m.learner_id = l.id AND m.institution_id = l.institution_id
     WHERE l.institution_id = ? AND m.id IS NULL`,
    [institutionId]
  );
  const [missingAtt] = await safeQuery(
    query,
    `SELECT COUNT(*) AS c FROM learners l
     WHERE l.institution_id = ?
       AND NOT EXISTS (
         SELECT 1 FROM attendance_records ar
         WHERE ar.institution_id = l.institution_id
           AND ar.person_id = l.id
           AND ar.attendance_type = 'Learner'
           AND DATE(ar.attendance_date) = CURDATE()
       )`,
    [institutionId]
  );
  const discipline = await buildDisciplineAnalytics(query, institutionId);
  return {
    missingMarks: toNum(missingMarks?.c),
    missingAttendance: toNum(missingAtt?.c),
    pendingAdmissions: toNum(pendingAdm?.c),
    pendingTransfers: 0,
    pendingApprovals: 0,
    outstandingDiscipline: toNum(discipline.disciplineOpen),
    items: [
      { key: "missing_marks", label: "Learners without marks", count: toNum(missingMarks?.c) },
      { key: "missing_attendance", label: "Learners not marked today", count: toNum(missingAtt?.c) },
      { key: "pending_admissions", label: "Pending admissions", count: toNum(pendingAdm?.c) },
      { key: "discipline_open", label: "Open discipline cases", count: toNum(discipline.disciplineOpen) }
    ].filter((a) => a.count > 0)
  };
}

function buildExecutiveSummary(payload) {
  const lines = [];
  const learners = payload.overview?.learners?.total || 0;
  const att = payload.attendance?.learnerRate;
  if (learners > 0) lines.push(`Institution register holds ${learners.toLocaleString()} learners.`);
  if (att != null) lines.push(`Learner attendance stands at ${att}%.`);
  const topGrade = (payload.performance?.gradePerformance || [])[0];
  if (topGrade?.meanScore) {
    lines.push(`${topGrade.grade} recorded mean score ${topGrade.meanScore}.`);
  }
  const topSubject = (payload.performance?.learningAreaPerformance || [])[0];
  if (topSubject?.subject) {
    lines.push(`${topSubject.subject} is the strongest learning area at mean ${topSubject.meanScore}.`);
  }
  const weakSubject = [...(payload.performance?.learningAreaPerformance || [])].pop();
  if (weakSubject?.subject && topSubject?.subject !== weakSubject.subject) {
    lines.push(`${weakSubject.subject} performance may require intervention (mean ${weakSubject.meanScore}).`);
  }
  const openDisc = payload.discipline?.disciplineOpen || 0;
  if (openDisc > 0) lines.push(`${openDisc} disciplinary case(s) remain unresolved.`);
  if (!lines.length) lines.push("No institutional analytics available yet — register learners, attendance, and marks to populate this dashboard.");
  return lines;
}

/**
 * Build complete institution command center payload — all metrics from live DB records.
 */
async function fetchRecentInstitutionActivity(query, institutionId, limit = 40) {
  const { fetchRecentActivityLogIds, fetchActivityLogsByIds } = require("../utils/activityLogQuery");
  const safeLimit = Math.min(Math.max(Number(limit || 40), 1), 200);
  const ids = await fetchRecentActivityLogIds(query, {
    institutionId,
    limit: safeLimit,
    orderBy: "created_at"
  });
  const rows = await fetchActivityLogsByIds(
    query,
    ids,
    `a.id, a.actor_user_id, a.actor_role, a.action, a.entity_name, a.entity_id, a.details_json, a.created_at,
            u.full_name AS actor_name, u.username AS actor_username`,
    `FROM activity_logs a
     LEFT JOIN users u ON u.id = a.actor_user_id`
  ).catch(() => []);
  return rows.map((row) => {
    let details = {};
    try {
      details = typeof row.details_json === "string" ? JSON.parse(row.details_json) : row.details_json || {};
    } catch (_) {
      details = {};
    }
    return {
      id: row.id,
      actor_name: row.actor_name || row.actor_username || row.actor_user_id,
      actor_role: row.actor_role,
      action: row.action,
      entity_name: row.entity_name,
      entity_id: row.entity_id,
      created_at: row.created_at,
      summary: details.activity_done || details.message || row.action
    };
  });
}

async function buildInstitutionCommandCenter(query, institutionId, filters = {}) {
  if (!institutionId) {
    return { ok: false, error: "Institution scope required.", sections: {} };
  }

  const [
    overviewLearners,
    overviewStaff,
    attendance,
    dashboardExtras,
    discipline,
    dutyRoster,
    staffAnalytics,
    timetable,
    cbc,
    inclusion,
    events,
    alerts,
    intel,
    institutionActivity
  ] = await Promise.all([
    fetchLearnerOverview(query, institutionId),
    fetchStaffOverview(query, institutionId),
    fetchAttendanceCenter(query, institutionId),
    buildInstitutionDashboardExtras(query, institutionId, filters),
    buildDisciplineAnalytics(query, institutionId),
    fetchDutyRoster(query, institutionId),
    fetchStaffAnalytics(query, institutionId),
    fetchTimetableAnalytics(query, institutionId),
    fetchCbcAnalytics(query, institutionId),
    fetchInclusionAnalytics(query, institutionId),
    fetchEvents(query, institutionId),
    fetchAlerts(query, institutionId),
    buildInstitutionIntelMetrics(query, institutionId, filters),
    fetchRecentInstitutionActivity(query, institutionId)
  ]);

  const streamPopulation = await fetchStreamPopulation(query, institutionId);
  const performance = await fetchPerformanceCenter(query, institutionId, filters);

  const payload = {
    ok: true,
    generatedAt: new Date().toISOString(),
    institutionId,
    overview: {
      learners: overviewLearners,
      staff: overviewStaff
    },
    attendance,
    gradePopulation: dashboardExtras.learnersByGrade || [],
    streamPopulation,
    hasStreams: streamPopulation.length > 0,
    performance,
    discipline: {
      ...discipline,
      suspensions: dashboardExtras.gradeMisconductSummary?.grades?.reduce((s, g) => s + g.total, 0) || 0
    },
    dutyRoster,
    staffAnalytics,
    timetable,
    cbc,
    inclusion,
    events,
    alerts,
    intel,
    institutionActivity,
    executiveSummary: []
  };

  payload.executiveSummary = buildExecutiveSummary(payload);
  return payload;
}

module.exports = {
  buildInstitutionCommandCenter,
  buildExecutiveSummary,
  fetchRecentInstitutionActivity
};
