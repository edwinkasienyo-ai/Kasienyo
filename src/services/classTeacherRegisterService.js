"use strict";

const { findUserForProfile } = require("./institutionStaffIdentitySyncService");

function clean(v) {
  return String(v ?? "").trim();
}

async function listClassTeacherAssignments(query, institutionId, filters = {}) {
  const params = [institutionId];
  let sql = `SELECT id, institution_id, grade, stream, teacher_profile_id, teacher_name, user_id, academic_year, updated_at
             FROM class_teacher_assignments WHERE institution_id = ?`;
  if (filters.grade) {
    sql += " AND grade = ?";
    params.push(filters.grade);
  }
  if (filters.stream) {
    sql += " AND stream = ?";
    params.push(filters.stream);
  }
  sql += " ORDER BY grade ASC, stream ASC";
  return query(sql, params).catch(() => []);
}

async function resolveClassTeacherForGradeStream(query, institutionId, grade, stream) {
  const g = clean(grade);
  const s = clean(stream) || "All";
  if (!g) return null;

  const rows = await query(
    `SELECT teacher_name, teacher_profile_id, user_id
     FROM class_teacher_assignments
     WHERE institution_id = ? AND grade = ? AND stream IN (?, 'All')
     ORDER BY CASE WHEN stream = ? THEN 0 WHEN stream = 'All' THEN 1 ELSE 2 END
     LIMIT 1`,
    [institutionId, g, s, s]
  ).catch(() => []);

  if (rows[0]?.teacher_name) return clean(rows[0].teacher_name);

  const fallback = await query(
    `SELECT teacher_profile_id, teacher_name, grade, stream,
            COUNT(DISTINCT learning_area) AS la_count
     FROM teacher_timetable
     WHERE institution_id = ? AND grade = ? AND stream IN (?, 'All')
     GROUP BY teacher_profile_id, teacher_name, grade, stream
     ORDER BY la_count DESC LIMIT 1`,
    [institutionId, g, s]
  ).catch(() => []);

  return clean(fallback[0]?.teacher_name) || null;
}

async function syncClassTeacherUserScope(query, institutionId, teacherProfileId, grade, stream) {
  if (!teacherProfileId) return null;
  const profileRows = await query(
    `SELECT id, user_id, full_name FROM teacher_profiles
     WHERE institution_id = ? AND id = ? LIMIT 1`,
    [institutionId, teacherProfileId]
  ).catch(() => []);
  const profile = profileRows[0];
  if (!profile) return null;

  let userId = Number(profile.user_id || 0) || null;
  if (!userId) {
    const linked = await findUserForProfile(query, institutionId, profile, "teacher_profiles");
    userId = linked?.id ? Number(linked.id) : null;
  }
  if (!userId) return null;

  await query(
    `UPDATE users SET assigned_grade = ?, assigned_stream = ?,
       role = CASE
         WHEN UPPER(REPLACE(COALESCE(role, ''), ' ', '_')) IN ('TEACHER', 'CLASS_TEACHER', '')
         THEN 'CLASS_TEACHER'
         ELSE role
       END
     WHERE id = ? AND institution_id = ?`,
    [clean(grade), clean(stream) || null, userId, institutionId]
  ).catch(() => {});

  return userId;
}

async function saveClassTeacherAssignment(query, institutionId, body, actorUserId) {
  const grade = clean(body.grade);
  const stream = clean(body.stream) || "All";
  const teacherProfileId = Number(body.teacher_profile_id || 0) || null;
  const teacherName = clean(body.teacher_name);
  const academicYear = clean(body.academic_year) || null;

  if (!grade) return { error: "Grade is required.", status: 400 };
  if (!teacherName && !teacherProfileId) {
    return { error: "Select a class teacher.", status: 400 };
  }

  let resolvedName = teacherName;
  let userId = null;
  if (teacherProfileId) {
    const rows = await query(
      `SELECT id, user_id, full_name FROM teacher_profiles
       WHERE institution_id = ? AND id = ? LIMIT 1`,
      [institutionId, teacherProfileId]
    ).catch(() => []);
    if (rows[0]) {
      resolvedName = clean(rows[0].full_name) || resolvedName;
      userId = await syncClassTeacherUserScope(query, institutionId, teacherProfileId, grade, stream);
    }
  }

  await query(
    `INSERT INTO class_teacher_assignments
       (institution_id, grade, stream, teacher_profile_id, teacher_name, user_id, academic_year, assigned_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       teacher_profile_id = VALUES(teacher_profile_id),
       teacher_name = VALUES(teacher_name),
       user_id = VALUES(user_id),
       academic_year = VALUES(academic_year),
       assigned_by = VALUES(assigned_by),
       updated_at = CURRENT_TIMESTAMP`,
    [institutionId, grade, stream, teacherProfileId, resolvedName, userId, academicYear, actorUserId || null]
  );

  return {
    ok: true,
    assignment: {
      grade,
      stream,
      teacher_profile_id: teacherProfileId,
      teacher_name: resolvedName,
      user_id: userId
    }
  };
}

module.exports = {
  listClassTeacherAssignments,
  saveClassTeacherAssignment,
  resolveClassTeacherForGradeStream
};
