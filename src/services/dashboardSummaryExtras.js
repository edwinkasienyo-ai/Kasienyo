"use strict";

const PASS_MARK_THRESHOLD = 50;

const {
  buildInstitutionSummaryStats,
  flattenWeeklyHeatmap,
  meanGradeFromScore
} = require("./dashboardAnalyticsEnrichment");

function cleanValue(v) {
  return v == null ? "" : String(v).trim();
}

async function safeQuery(query, sql, params = []) {
  try {
    return await query(sql, params);
  } catch (_) {
    return [];
  }
}

function parseAcademicYearFilter(academicYear = "") {
  const raw = cleanValue(academicYear);
  if (!raw) return { years: [], label: "" };
  const slash = raw.match(/^(\d{4})\/(\d{4})$/);
  if (slash) return { years: [Number(slash[1]), Number(slash[2])], label: raw };
  const dash = raw.match(/^(\d{4})-(\d{4})$/);
  if (dash) return { years: [Number(dash[1]), Number(dash[2])], label: raw };
  const single = raw.match(/^(\d{4})$/);
  if (single) {
    const y = Number(single[1]);
    return { years: [y, y + 1], label: raw };
  }
  return { years: [], label: raw };
}

function buildLearnersByGrade(genderRows = [], attendanceRows = []) {
  const gradeMap = new Map();
  genderRows.forEach((row) => {
    const grade = cleanValue(row.grade) || "—";
    if (!gradeMap.has(grade)) {
      gradeMap.set(grade, { grade, male: 0, female: 0, total: 0, present: 0, absent: 0 });
    }
    const entry = gradeMap.get(grade);
    const count = Number(row.total || 0);
    const gender = cleanValue(row.gender).toLowerCase();
    if (gender === "male") entry.male += count;
    else if (gender === "female") entry.female += count;
    entry.total += count;
  });
  const attMap = new Map(attendanceRows.map((row) => [cleanValue(row.grade), row]));
  gradeMap.forEach((entry, grade) => {
    const att = attMap.get(grade) || {};
    entry.present = Number(att.present || 0);
    entry.absent = Number(att.absent || 0);
  });
  return Array.from(gradeMap.values()).sort((a, b) =>
    String(a.grade).localeCompare(String(b.grade), undefined, { numeric: true })
  );
}

function buildMarkClause(institutionId, filters = {}) {
  const gradeFilter = cleanValue(filters.grade);
  const streamFilter = cleanValue(filters.stream);
  const termFilter = cleanValue(filters.term);
  const examTypeFilter = cleanValue(filters.exam_type || filters.examType);
  const academicYear = parseAcademicYearFilter(filters.academic_year);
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
  if (termFilter) {
    markWhere.push("term = ?");
    markParams.push(termFilter);
  }
  if (examTypeFilter) {
    markWhere.push("exam_type = ?");
    markParams.push(examTypeFilter);
  }
  if (academicYear.years.length) {
    markWhere.push("(year IS NULL OR year IN (?, ?))");
    markParams.push(academicYear.years[0], academicYear.years[1] || academicYear.years[0]);
  }
  return { markClause: markWhere.join(" AND "), markParams, academicYear };
}

async function fetchMarkAggregates(query, institutionId, filters = {}) {
  const { markClause, markParams } = buildMarkClause(institutionId, filters);

  const perfRows = await safeQuery(
    query,
    `SELECT term,
            ROUND(AVG(COALESCE(percentage, marks)), 2) AS mean_score,
            COUNT(*) AS total_entries
     FROM academic_marks WHERE ${markClause}
     GROUP BY term ORDER BY term`,
    markParams
  );

  const meanGradeRows = await safeQuery(
    query,
    `SELECT grade AS label, ROUND(AVG(COALESCE(percentage, marks)), 2) AS value
     FROM academic_marks WHERE ${markClause}
     GROUP BY grade ORDER BY grade`,
    markParams
  );

  const subjectMeanRows = await safeQuery(
    query,
    `SELECT subject AS label, ROUND(AVG(COALESCE(percentage, marks)), 1) AS value
     FROM academic_marks WHERE ${markClause}
     GROUP BY subject ORDER BY value DESC`,
    markParams
  );

  const streamMeanRows = await safeQuery(
    query,
    `SELECT COALESCE(NULLIF(TRIM(stream), ''), 'Unassigned') AS label,
            ROUND(AVG(COALESCE(percentage, marks)), 1) AS value
     FROM academic_marks WHERE ${markClause}
     GROUP BY stream ORDER BY stream`,
    markParams
  );

  const [overallMeanRow] = await safeQuery(
    query,
    `SELECT ROUND(AVG(COALESCE(percentage, marks)), 1) AS mean_score,
            COUNT(*) AS total_entries
     FROM academic_marks WHERE ${markClause}`,
    markParams
  );

  const learnerAvgRows = await safeQuery(
    query,
    `SELECT grade, learner_id,
            ROUND(AVG(COALESCE(percentage, marks)), 2) AS avg_score
     FROM academic_marks WHERE ${markClause}
     GROUP BY grade, learner_id`,
    markParams
  );

  const performanceByExam = await safeQuery(
    query,
    `SELECT exam_type AS learning_area, exam_type AS subject,
            ROUND(AVG(COALESCE(percentage, marks)), 2) AS meanScore,
            COUNT(*) AS totalEntries
     FROM academic_marks WHERE ${markClause}
     GROUP BY exam_type ORDER BY meanScore DESC`,
    markParams
  );

  const matrixRows = await safeQuery(
    query,
    `SELECT grade,
            COALESCE(NULLIF(TRIM(stream), ''), '—') AS stream,
            subject AS learning_area,
            ROUND(AVG(COALESCE(percentage, marks)), 1) AS mean
     FROM academic_marks WHERE ${markClause}
     GROUP BY grade, stream, subject`,
    markParams
  );

  const totalEntries = Number(overallMeanRow?.total_entries || 0);
  return {
    perfRows,
    meanGradeRows,
    subjectMeanRows,
    streamMeanRows,
    overallMeanRow,
    learnerAvgRows,
    performanceByExam,
    matrixRows,
    hasData: totalEntries > 0
  };
}
function buildPassRateByGrade(learnerAvgRows = []) {
  const byGrade = new Map();
  learnerAvgRows.forEach((row) => {
    const grade = cleanValue(row.grade) || "—";
    if (!byGrade.has(grade)) byGrade.set(grade, { passed: 0, total: 0 });
    const entry = byGrade.get(grade);
    entry.total += 1;
    const avg = Number(row.avg_score || 0);
    if (avg >= PASS_MARK_THRESHOLD) entry.passed += 1;
  });
  return Array.from(byGrade.entries()).map(([grade, stats]) => {
    const hasData = stats.total > 0;
    const passRate = hasData ? Math.round((stats.passed / stats.total) * 100) : null;
    return {
      grade,
      passRate,
      hasData,
      passed: stats.passed,
      total: stats.total,
      label: hasData ? `${passRate}%` : "No data"
    };
  });
}

function buildGradeExamPerformance(passRateRows = [], meanRows = []) {
  const meanMap = new Map(
    meanRows.map((r) => {
      const grade = cleanValue(r.grade || r.label);
      const val = Number(r.mean_score ?? r.value ?? 0);
      return [grade, val];
    })
  );
  const passMap = new Map(passRateRows.map((r) => [cleanValue(r.grade), r]));
  const grades = new Set([...meanMap.keys(), ...passMap.keys()]);
  return {
    grades: Array.from(grades)
      .filter((g) => g && g !== "—")
      .sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }))
      .map((grade) => {
        const pass = passMap.get(grade) || {};
        return {
          grade,
          meanScore: meanMap.get(grade) || 0,
          currentMeanScore: meanMap.get(grade) || 0,
          passRate: pass.passRate,
          hasData: pass.hasData || meanMap.has(grade),
          label: pass.label || (meanMap.has(grade) ? String(meanMap.get(grade)) : "No data")
        };
      })
  };
}

function buildPerformanceMatrix(matrixRows = []) {
  const grades = [...new Set(matrixRows.map((r) => cleanValue(r.grade)).filter(Boolean))].sort((a, b) =>
    String(a).localeCompare(String(b), undefined, { numeric: true })
  );
  const streams = [...new Set(matrixRows.map((r) => cleanValue(r.stream) || "—"))].sort();
  const learningAreas = [...new Set(matrixRows.map((r) => cleanValue(r.learning_area)).filter(Boolean))].sort();
  const cells = matrixRows.map((r) => ({
    grade: cleanValue(r.grade),
    stream: cleanValue(r.stream) || "—",
    learning_area: cleanValue(r.learning_area),
    mean: Number(r.mean || 0)
  }));
  return { grades, streams: streams.length ? streams : ["—"], learningAreas, cells };
}

function buildWeeklyHeatmap(heatmapRows = []) {
  const gradeMap = new Map();
  heatmapRows.forEach((row) => {
    const grade = cleanValue(row.grade) || "—";
    const dow = Number(row.dow || 0);
    if (!gradeMap.has(grade)) gradeMap.set(grade, {});
    gradeMap.get(grade)[dow] = Number(row.pct || 0);
  });
  const grades = Array.from(gradeMap.keys()).sort((a, b) =>
    String(a).localeCompare(String(b), undefined, { numeric: true })
  );
  return {
    grades: grades.map((grade) => {
      const cells = gradeMap.get(grade) || {};
      return {
        grade,
        cells: [2, 3, 4, 5, 6, 7, 1].map((dow) => cells[dow] ?? 0)
      };
    })
  };
}

function inferStaffGenderFromId(idNumber = "") {
  const digits = String(idNumber || "").replace(/\D/g, "");
  if (digits.length < 7) return "unknown";
  const genderDigit = Number(digits.charAt(6));
  if (!Number.isFinite(genderDigit)) return "unknown";
  return genderDigit % 2 === 1 ? "male" : "female";
}

async function buildStaffOverview(query, institutionId) {
  const teachers = await safeQuery(
    query,
    `SELECT id, full_name, id_number FROM teacher_profiles WHERE institution_id = ?`,
    [institutionId]
  );
  const support = await safeQuery(
    query,
    `SELECT id, full_name, id_number FROM non_teaching_staff_profiles WHERE institution_id = ?`,
    [institutionId]
  );
  let teachersMale = 0;
  let teachersFemale = 0;
  let teachersOther = 0;
  teachers.forEach((row) => {
    const inferred = inferStaffGenderFromId(row.id_number);
    if (inferred === "male") teachersMale += 1;
    else if (inferred === "female") teachersFemale += 1;
    else teachersOther += 1;
  });
  let supportMale = 0;
  let supportFemale = 0;
  support.forEach((row) => {
    const inferred = inferStaffGenderFromId(row.id_number);
    if (inferred === "male") supportMale += 1;
    else if (inferred === "female") supportFemale += 1;
  });
  const supportTotal = support.length;
  const teachersTotal = teachers.length;
  return {
    total: teachersTotal + supportTotal,
    teachers: teachersTotal,
    supportStaff: supportTotal,
    male: supportMale,
    female: supportFemale,
    supportMale,
    supportFemale,
    other: teachersOther,
    teachersMale,
    teachersFemale,
    teachersOther
  };
}

/**
 * Institution-scoped dashboard enrichments: population, performance, pass rates, heatmaps.
 */
async function buildInstitutionDashboardExtras(query, institutionId, filters = {}) {
  const empty = {
    learnersByGrade: [],
    gradePopulationSummary: { grades: [] },
    performanceTrendByTerm: [],
    institutionStreams: [],
    passRateByGrade: [],
    gradeExamPerformance: { grades: [] },
    performanceByExam: [],
    performanceMatrix: { grades: [], streams: ["—"], learningAreas: [], cells: [] },
    gradeMisconductSummary: { grades: [] },
    weeklyAttendanceHeatmap: { grades: [] },
    staffOverview: { total: 0, male: 0, female: 0, teachers: 0, supportStaff: 0 },
    staffGenderBreakdown: { teachersMale: 0, teachersFemale: 0, teachersOther: 0, supportStaff: 0 },
    lessonAttendanceSummary: { scheduled: 0, completed: 0, missed: 0, late: 0, compliance_pct: 0 },
    lessonCoverageByTeacher: [],
    lessonCoveragePct: 0,
    examTypes: [],
    frequentlyActiveLearners: 0,
    selectedAcademicYear: ""
  };
  if (!institutionId) return empty;

  const gradeFilter = cleanValue(filters.grade);
  const streamFilter = cleanValue(filters.stream);
  const termFilter = cleanValue(filters.term);
  const examTypeFilter = cleanValue(filters.exam_type || filters.examType);
  const academicYear = parseAcademicYearFilter(filters.academic_year);
  const matrixDate = cleanValue(filters.matrix_date);
  const heatmapPeriod = cleanValue(filters.heatmap_period) || "week";
  const heatmapAnchor = cleanValue(filters.heatmap_anchor) || matrixDate;

  const learnerWhere = ["institution_id = ?"];
  const learnerParams = [institutionId];
  if (gradeFilter) {
    learnerWhere.push("grade = ?");
    learnerParams.push(gradeFilter);
  }
  if (streamFilter) {
    learnerWhere.push("stream = ?");
    learnerParams.push(streamFilter);
  }
  const learnerClause = learnerWhere.join(" AND ");

  const genderRows = await safeQuery(
    query,
    `SELECT grade, gender, COUNT(*) AS total
     FROM learners WHERE ${learnerClause}
     GROUP BY grade, gender ORDER BY grade`,
    learnerParams
  );

  const attendanceRows = await safeQuery(
    query,
    `SELECT grade,
            SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) AS present,
            SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent
     FROM attendance_records
     WHERE institution_id = ?
       AND attendance_type = 'Learner'
       AND DATE(attendance_date) = CURDATE()
       ${gradeFilter ? "AND grade = ?" : ""}
     GROUP BY grade`,
    gradeFilter ? [institutionId, gradeFilter] : [institutionId]
  );

  const learnersByGrade = buildLearnersByGrade(genderRows, attendanceRows);

  const countRows = await safeQuery(
    query,
    `SELECT COUNT(*) AS c FROM learners WHERE ${learnerClause}`,
    learnerParams
  );
  const filteredLearnerCount = Number(countRows[0]?.c || 0);

  const [freqActiveRow] = await safeQuery(
    query,
    `SELECT COUNT(DISTINCT person_id) AS c
     FROM attendance_records
     WHERE institution_id = ?
       AND attendance_type = 'Learner'
       AND status = 'Present'
       AND attendance_date >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)`,
    [institutionId]
  );
  const frequentlyActiveLearners = Number(freqActiveRow?.c || 0);

  const streamRows = await safeQuery(
    query,
    `SELECT DISTINCT stream FROM learners
     WHERE institution_id = ? AND TRIM(COALESCE(stream, '')) <> ''
     ORDER BY stream`,
    [institutionId]
  );

  const markFilters = {
    grade: gradeFilter,
    stream: streamFilter,
    term: termFilter,
    exam_type: examTypeFilter,
    academic_year: academicYear.label
  };
  let markStats = await fetchMarkAggregates(query, institutionId, markFilters);
  if (!markStats.hasData) {
    markStats = await fetchMarkAggregates(query, institutionId, {
      grade: gradeFilter,
      stream: streamFilter
    });
    markStats.usedFallback = true;
  }

  const {
    perfRows,
    meanGradeRows,
    subjectMeanRows,
    streamMeanRows,
    overallMeanRow,
    learnerAvgRows,
    performanceByExam,
    matrixRows
  } = markStats;

  const passRateByGrade = buildPassRateByGrade(learnerAvgRows);
  const gradeExamPerformance = buildGradeExamPerformance(passRateByGrade, meanGradeRows);

  const examTypeRows = await safeQuery(
    query,
    `SELECT DISTINCT exam_type FROM academic_marks
     WHERE institution_id = ? AND TRIM(COALESCE(exam_type, '')) <> ''
     ORDER BY exam_type`,
    [institutionId]
  );

  const misconductRows = await safeQuery(
    query,
    `SELECT COALESCE(NULLIF(TRIM(grade), ''), '—') AS grade, COUNT(*) AS total
     FROM misconduct_records WHERE institution_id = ?
     GROUP BY grade ORDER BY grade`,
    [institutionId]
  );

  const anchorDate = heatmapAnchor || matrixDate || new Date().toISOString().slice(0, 10);
  let intervalDays = 6;
  if (heatmapPeriod === "month") intervalDays = 30;
  else if (heatmapPeriod === "year") intervalDays = 365;
  const heatmapRows = await safeQuery(
    query,
    `SELECT grade, DAYOFWEEK(attendance_date) AS dow,
            ROUND(100 * SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 1) AS pct
     FROM attendance_records
     WHERE institution_id = ?
       AND attendance_type = 'Learner'
       AND attendance_date >= DATE_SUB(?, INTERVAL ? DAY)
       ${gradeFilter ? "AND grade = ?" : ""}
     GROUP BY grade, DAYOFWEEK(attendance_date)`,
    gradeFilter
      ? [institutionId, anchorDate, intervalDays, gradeFilter]
      : [institutionId, anchorDate, intervalDays]
  );

  const staffOverview = await buildStaffOverview(query, institutionId);

  const [planRow] = await safeQuery(
    query,
    `SELECT
       SUM(CASE WHEN status IN ('submitted','pending','approved') THEN 1 ELSE 0 END) AS submitted,
       SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved
     FROM lesson_plans WHERE institution_id = ?`,
    [institutionId]
  );
  const lessonPlansSubmitted = Number(planRow?.submitted || 0);
  const lessonPlansApproved = Number(planRow?.approved || 0);
  const lessonCoveragePct = lessonPlansSubmitted
    ? Math.round((lessonPlansApproved / lessonPlansSubmitted) * 100)
    : 0;

  const coverageRows = await safeQuery(
    query,
    `SELECT tp.full_name AS name,
            COALESCE(NULLIF(TRIM(tp.learning_area), ''), tp.major_subject, 'Unassigned') AS learning_area,
            ROUND(100 * SUM(CASE WHEN lp.status = 'approved' THEN 1 ELSE 0 END) / NULLIF(COUNT(lp.id), 0), 0) AS pct
     FROM teacher_profiles tp
     LEFT JOIN lesson_plans lp ON lp.institution_id = tp.institution_id
       AND (lp.teacher_name = tp.full_name OR lp.created_by_user_id = CAST(tp.id AS CHAR))
     WHERE tp.institution_id = ?
     GROUP BY tp.id, tp.full_name, tp.learning_area, tp.major_subject
     ORDER BY pct DESC LIMIT 24`,
    [institutionId]
  );

  const [lessonClockRow] = await safeQuery(
    query,
    `SELECT
       COUNT(DISTINCT teacher_timetable_id) AS scheduled,
       SUM(CASE WHEN event_type = 'clock_in' THEN 1 ELSE 0 END) AS clock_ins,
       SUM(CASE WHEN event_type = 'clock_out' THEN 1 ELSE 0 END) AS clock_outs
     FROM lesson_clock_events
     WHERE institution_id = ? AND lesson_date = CURDATE()`,
    [institutionId]
  );
  const scheduled = Number(lessonClockRow?.scheduled || 0);
  const clockIns = Number(lessonClockRow?.clock_ins || 0);
  const weeklyHeatmap = buildWeeklyHeatmap(heatmapRows);
  const summaryStats = await buildInstitutionSummaryStats(query, institutionId);
  const teachersByLearningArea = await safeQuery(
    query,
    `SELECT COALESCE(NULLIF(TRIM(learning_area), ''), NULLIF(TRIM(major_subject), ''), 'Unassigned') AS learning_area,
            COUNT(*) AS total
     FROM teacher_profiles WHERE institution_id = ?
     GROUP BY learning_area ORDER BY total DESC`,
    [institutionId]
  );
  const meanScoreVal = overallMeanRow?.mean_score != null ? Number(overallMeanRow.mean_score) : null;

  return {
    learnersByGrade,
    learnersByGradeGender: learnersByGrade,
    gradePopulationSummary: { grades: learnersByGrade },
    filteredLearnerCount,
    frequentlyActiveLearners,
    performanceTrendByTerm: perfRows.map((row) => ({
      term: row.term,
      mean_score: Number(row.mean_score || 0),
      meanScore: Number(row.mean_score || 0),
      total_entries: Number(row.total_entries || 0),
      totalEntries: Number(row.total_entries || 0)
    })),
    institutionStreams: streamRows.map((row) => cleanValue(row.stream)).filter(Boolean),
    passRateByGrade,
    gradeExamPerformance,
    overallMeanScore: overallMeanRow?.mean_score != null ? Number(overallMeanRow.mean_score) : null,
    instMeanByLearningArea: (subjectMeanRows || []).map((r) => ({
      label: r.label,
      value: Number(r.value || 0)
    })),
    instMeanByStream: (streamMeanRows || []).map((r) => ({
      label: r.label,
      value: Number(r.value || 0)
    })),
    instMeanByGrade: (meanGradeRows || []).map((r) => ({
      label: r.label || r.grade,
      value: Number(r.value ?? r.mean_score ?? 0)
    })),
    performanceByLearningArea: (subjectMeanRows || []).map((r) => ({
      learning_area: r.label,
      subject: r.label,
      meanScore: Number(r.value || 0),
      totalEntries: 0
    })),
    performanceByExam: (performanceByExam || []).map((row) => ({
      learning_area: row.learning_area,
      subject: row.subject,
      meanScore: Number(row.meanScore || 0),
      totalEntries: Number(row.totalEntries || 0)
    })),
    performanceMatrix: buildPerformanceMatrix(matrixRows),
    gradeMisconductSummary: {
      grades: misconductRows.map((r) => ({
        grade: r.grade,
        total: Number(r.total || 0),
        incidents: Number(r.total || 0)
      }))
    },
    weeklyAttendanceHeatmap: weeklyHeatmap,
    weeklyAttendanceHeatmapFlat: flattenWeeklyHeatmap(weeklyHeatmap),
    teachersByLearningArea: teachersByLearningArea.map((r) => ({
      learning_area: r.learning_area,
      total: Number(r.total || 0),
      count: Number(r.total || 0)
    })),
    meanGrade: meanGradeFromScore(meanScoreVal),
    lessonsToday: summaryStats.lessonsToday,
    totalPwd: summaryStats.totalPwd,
    pwdMale: summaryStats.pwdMale,
    pwdFemale: summaryStats.pwdFemale,
    totalClasses: summaryStats.totalClasses,
    totalStreams: summaryStats.totalStreams,
    classCount: summaryStats.totalClasses,
    streamCount: summaryStats.totalStreams,
    staffOverview,
    staffGenderBreakdown: {
      teachersMale: staffOverview.teachersMale,
      teachersFemale: staffOverview.teachersFemale,
      teachersOther: staffOverview.teachersOther,
      supportStaff: staffOverview.supportStaff
    },
    lessonAttendanceSummary: {
      scheduled,
      completed: clockIns,
      missed: Math.max(0, scheduled - clockIns),
      late: 0,
      compliance_pct: scheduled ? Math.round((clockIns / scheduled) * 100) : 0
    },
    lessonCoverageByTeacher: coverageRows.map((r) => ({
      name: r.name,
      learning_area: r.learning_area,
      pct: Number(r.pct || 0)
    })),
    lessonCoveragePct,
    lessonPlansSubmitted,
    lessonPlansApproved,
    examTypes: examTypeRows.map((r) => cleanValue(r.exam_type)).filter(Boolean),
    selectedAcademicYear: academicYear.label,
    filters: {
      grade: gradeFilter,
      stream: streamFilter,
      term: termFilter,
      exam_type: examTypeFilter,
      academic_year: academicYear.label
    }
  };
}

module.exports = {
  buildInstitutionDashboardExtras,
  buildLearnersByGrade,
  PASS_MARK_THRESHOLD
};
