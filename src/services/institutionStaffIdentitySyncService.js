"use strict";

const { getTableColumns } = require("../utils/tableColumns");

function clean(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function normName(value) {
  return clean(value).toLowerCase();
}

function namesEqual(a, b) {
  const left = normName(a);
  const right = normName(b);
  return Boolean(left && right && left === right);
}

function phoneDigits(value) {
  return String(value || "").replace(/\D/g, "");
}

async function tableHasColumns(query, tableName, columns = []) {
  const cols = await getTableColumns(tableName).catch(() => new Set());
  return columns.every((c) => cols.has(c));
}

async function safeUpdate(query, sql, params) {
  try {
    const result = await query(sql, params);
    return Number(result?.affectedRows || 0);
  } catch (_) {
    return 0;
  }
}

async function loadUser(query, institutionId, userId) {
  if (!userId) return null;
  const rows = await query(
    `SELECT id, institution_id, full_name, email, phone, role
     FROM users
     WHERE id = ? AND institution_id = ?
     LIMIT 1`,
    [userId, institutionId]
  ).catch(() => []);
  return rows[0] || null;
}

const SYSTEM_ONLY_USER_ROLES = new Set([
  "SUPER_SYSTEM_DEVELOPER",
  "SYSTEM_DEVELOPER",
  "SYSTEM_ADMINISTRATOR",
  "ADMIN",
  "MOD",
  "TSC"
]);

function normalizeUserRole(role = "") {
  return String(role || "")
    .trim()
    .toUpperCase()
    .replace(/[\s/\-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
}

function profileTableForUserRole(role = "") {
  const normalized = normalizeUserRole(role);
  if (!normalized || SYSTEM_ONLY_USER_ROLES.has(normalized)) return null;
  if (normalized === "NON_TEACHING_STAFF" || normalized.startsWith("NTS_")) {
    return "non_teaching_staff_profiles";
  }
  if (normalized === "BOM" || normalized.startsWith("BOM_") || normalized === "BOARD_MEMBER") {
    return "bom_profiles";
  }
  if (normalized.startsWith("PA_") || normalized === "PERSONAL_ASSISTANT") {
    return "pa_profiles";
  }
  if (normalized === "SERVICE_PROVIDER" || normalized === "SUPPLIER" || normalized === "CONTRACTOR") {
    return "service_provider_profiles";
  }
  return "teacher_profiles";
}

async function ensureBioProfileForUser(query, institutionId, user = {}) {
  const userId = Number(user.id || 0);
  if (!userId) return null;
  const profileTable = profileTableForUserRole(user.role);
  if (!profileTable) return null;

  const lookupUser = {
    id: userId,
    full_name: clean(user.full_name),
    email: clean(user.email),
    phone: clean(user.phone)
  };
  let profile = await findProfileForUser(query, institutionId, lookupUser, profileTable);
  if (profile?.id) {
    await linkProfileToUser(query, institutionId, profileTable, profile.id, userId);
    return profile;
  }

  const insertData = {
    institution_id: institutionId,
    full_name: lookupUser.full_name,
    user_id: userId,
    employment_status: "Active"
  };
  if (lookupUser.email && (await tableHasColumns(query, profileTable, ["email_address"]))) {
    insertData.email_address = lookupUser.email;
  }
  if (lookupUser.phone && (await tableHasColumns(query, profileTable, ["phone_number"]))) {
    insertData.phone_number = lookupUser.phone;
  }
  if (profileTable === "teacher_profiles") {
    if (await tableHasColumns(query, profileTable, ["tsc_number"])) insertData.tsc_number = "";
    if (await tableHasColumns(query, profileTable, ["id_number"])) insertData.id_number = "";
    if (await tableHasColumns(query, profileTable, ["category"])) {
      insertData.category = normalizeUserRole(user.role).startsWith("TP_") ? "TP/PTC/VL" : "Teacher";
    }
    if (await tableHasColumns(query, profileTable, ["employer_entity"]) && user.bioProfile?.employer_entity) {
      insertData.employer_entity = clean(user.bioProfile.employer_entity);
    }
  } else if (profileTable === "non_teaching_staff_profiles") {
    insertData.staff_number = `NTS-${userId}-${Date.now()}`;
  } else if (profileTable === "bom_profiles" || profileTable === "pa_profiles") {
    if (await tableHasColumns(query, profileTable, ["position"]) && user.bioProfile?.position) {
      insertData.position = clean(user.bioProfile.position);
    }
  }

  const columns = Object.keys(insertData).filter((column) => insertData[column] !== undefined);
  if (!columns.length || !lookupUser.full_name) return null;
  const placeholders = columns.map(() => "?").join(", ");
  const result = await query(
    `INSERT INTO ${profileTable} (${columns.join(", ")}) VALUES (${placeholders})`,
    columns.map((column) => insertData[column])
  ).catch(() => null);
  if (!result?.insertId) return null;
  profile = { id: result.insertId, ...insertData };
  await linkProfileToUser(query, institutionId, profileTable, profile.id, userId);
  return profile;
}

async function resolveStaffContactEmail(query, institutionId, { userId, staffName } = {}) {
  let uid = Number(userId || 0);
  let email = null;
  let fullName = clean(staffName);

  if (uid) {
    const userRows = await query(
      `SELECT id, email, full_name FROM users WHERE id = ? AND institution_id = ? LIMIT 1`,
      [uid, institutionId]
    ).catch(() => []);
    if (userRows[0]) {
      email = clean(userRows[0].email);
      fullName = clean(userRows[0].full_name) || fullName;
    }
  }

  if (!email && fullName) {
    const userRows = await query(
      `SELECT id, email, full_name FROM users
       WHERE institution_id = ? AND LOWER(TRIM(full_name)) = LOWER(?)
       LIMIT 1`,
      [institutionId, fullName]
    ).catch(() => []);
    if (userRows[0]) {
      uid = Number(userRows[0].id || 0) || uid;
      email = clean(userRows[0].email);
      fullName = clean(userRows[0].full_name) || fullName;
    }
  }

  if (!email) {
    const profileTables = ["teacher_profiles", "non_teaching_staff_profiles"];
    for (const table of profileTables) {
      if (!(await tableHasColumns(query, table, ["email_address"]))) continue;
      let rows = [];
      if (uid) {
        rows = await query(
          `SELECT email_address, full_name, user_id FROM ${table}
           WHERE institution_id = ? AND user_id = ?
           LIMIT 1`,
          [institutionId, uid]
        ).catch(() => []);
      }
      if (!rows[0]?.email_address && fullName) {
        rows = await query(
          `SELECT email_address, full_name, user_id FROM ${table}
           WHERE institution_id = ? AND LOWER(TRIM(full_name)) = LOWER(?)
           ORDER BY id ASC LIMIT 1`,
          [institutionId, fullName]
        ).catch(() => []);
      }
      const profileEmail = clean(rows[0]?.email_address);
      if (!profileEmail) continue;
      email = profileEmail;
      fullName = clean(rows[0].full_name) || fullName;
      const profileUserId = Number(rows[0].user_id || 0);
      const targetUserId = uid || profileUserId;
      if (targetUserId && !clean((await loadUser(query, institutionId, targetUserId))?.email)) {
        await updateUserIdentity(query, institutionId, targetUserId, { email: profileEmail });
      }
      if (profileUserId) uid = profileUserId;
      break;
    }
  }

  return { email: email || null, full_name: fullName, user_id: uid || null };
}

async function findUserForProfile(query, institutionId, profile, profileTable) {
  if (!profile) return null;
  const userId = Number(profile.user_id || 0);
  if (userId) {
    const linked = await loadUser(query, institutionId, userId);
    if (linked) return linked;
  }

  const email = clean(profile.email_address || profile.email);
  if (email) {
    const rows = await query(
      `SELECT id, institution_id, full_name, email, phone, role
       FROM users
       WHERE institution_id = ? AND LOWER(TRIM(email)) = LOWER(?)
       LIMIT 1`,
      [institutionId, email]
    ).catch(() => []);
    if (rows[0]) return rows[0];
  }

  const phone = phoneDigits(profile.phone_number || profile.phone);
  if (phone.length >= 9) {
    const rows = await query(
      `SELECT id, institution_id, full_name, email, phone, role
       FROM users
       WHERE institution_id = ?
         AND REPLACE(REPLACE(REPLACE(COALESCE(phone, ''), ' ', ''), '-', ''), '+', '') LIKE ?
       LIMIT 1`,
      [institutionId, `%${phone.slice(-9)}`]
    ).catch(() => []);
    if (rows[0]) return rows[0];
  }

  const name = clean(profile.full_name);
  if (name) {
    const rows = await query(
      `SELECT id, institution_id, full_name, email, phone, role
       FROM users
       WHERE institution_id = ? AND LOWER(TRIM(full_name)) = LOWER(?)
       LIMIT 1`,
      [institutionId, name]
    ).catch(() => []);
    if (rows[0]) return rows[0];
  }

  return null;
}

async function findProfileForUser(query, institutionId, user, profileTable) {
  if (!user) return null;
  const userId = Number(user.id || 0);
  const table = profileTable || "teacher_profiles";

  if (await tableHasColumns(query, table, ["user_id"]) && userId) {
    const byUser = await query(
      `SELECT * FROM ${table} WHERE institution_id = ? AND user_id = ? LIMIT 1`,
      [institutionId, userId]
    ).catch(() => []);
    if (byUser[0]) return byUser[0];
  }

  const name = clean(user.full_name);
  if (name) {
    const byName = await query(
      `SELECT * FROM ${table}
       WHERE institution_id = ? AND LOWER(TRIM(full_name)) = LOWER(?)
       ORDER BY id ASC LIMIT 1`,
      [institutionId, name]
    ).catch(() => []);
    if (byName[0]) return byName[0];
  }

  const email = clean(user.email);
  if (email && await tableHasColumns(query, table, ["email_address"])) {
    const byEmail = await query(
      `SELECT * FROM ${table}
       WHERE institution_id = ? AND LOWER(TRIM(email_address)) = LOWER(?)
       ORDER BY id ASC LIMIT 1`,
      [institutionId, email]
    ).catch(() => []);
    if (byEmail[0]) return byEmail[0];
  }

  const phone = phoneDigits(user.phone);
  if (phone.length >= 9 && await tableHasColumns(query, table, ["phone_number"])) {
    const byPhone = await query(
      `SELECT * FROM ${table}
       WHERE institution_id = ?
         AND REPLACE(REPLACE(REPLACE(COALESCE(phone_number, ''), ' ', ''), '-', ''), '+', '') LIKE ?
       ORDER BY id ASC LIMIT 1`,
      [institutionId, `%${phone.slice(-9)}`]
    ).catch(() => []);
    if (byPhone[0]) return byPhone[0];
  }

  return null;
}

async function linkProfileToUser(query, institutionId, profileTable, profileId, userId) {
  if (!profileId || !userId) return;
  if (!(await tableHasColumns(query, profileTable, ["user_id"]))) return;
  await safeUpdate(
    query,
    `UPDATE ${profileTable}
     SET user_id = ?, updated_at = NOW()
     WHERE institution_id = ? AND id = ? AND (user_id IS NULL OR user_id = 0 OR user_id = ?)`,
    [userId, institutionId, profileId, userId]
  );
}

function isTpVlUserRole(role = "") {
  return normalizeUserRole(role).startsWith("TP_");
}

function isTpVlTeacherProfile(profile = {}, userRole = "") {
  const category = clean(profile?.category || "").toUpperCase();
  if (category.includes("TP/PTC") || category.includes("TP/VL") || category === "TP/PTC/VL") return true;
  if (/^TP[\s/_-]/.test(category)) return true;
  return isTpVlUserRole(userRole);
}

function resolveTeacherCategoryFromUser(user = {}, profile = {}) {
  if (isTpVlUserRole(user.role)) return "TP/PTC/VL";
  const existing = clean(profile.category || "");
  if (existing && !/^tp/i.test(existing)) return existing;
  return "Teacher";
}

async function updateProfileIdentity(query, institutionId, profileTable, profileId, fields = {}) {
  if (!profileId) return 0;
  const sets = [];
  const params = [];
  if (fields.full_name != null && await tableHasColumns(query, profileTable, ["full_name"])) {
    sets.push("full_name = ?");
    params.push(clean(fields.full_name));
  }
  if (fields.email != null && await tableHasColumns(query, profileTable, ["email_address"])) {
    sets.push("email_address = ?");
    params.push(clean(fields.email) || null);
  }
  if (fields.phone != null && await tableHasColumns(query, profileTable, ["phone_number"])) {
    sets.push("phone_number = ?");
    params.push(clean(fields.phone) || null);
  }
  if (fields.category != null && await tableHasColumns(query, profileTable, ["category"])) {
    sets.push("category = ?");
    params.push(clean(fields.category) || null);
  }
  if (fields.user_id && await tableHasColumns(query, profileTable, ["user_id"])) {
    sets.push("user_id = ?");
    params.push(Number(fields.user_id));
  }
  const bioMap = [
    ["employer_entity", "employer_entity"],
    ["tsc_number", "tsc_number"],
    ["id_number", "id_number"],
    ["gender", "gender"],
    ["position", "position"],
    ["organisation_name", "organisation_name"],
    ["staff_number", "staff_number"],
    ["company_name", "company_name"],
    ["service_rendered", "service_rendered"],
    ["kra_pin", "kra_pin"],
    ["bank_name", "bank_name"],
    ["bank_account", "bank_account"],
    ["provider_category", "provider_category"],
    ["postal_address", "postal_address"],
    ["postal_code", "postal_code"],
    ["town", "town"],
    ["major_subject", "major_subject"],
    ["other_subject", "other_subject"],
    ["employment_status", "employment_status"]
  ];
  for (const [fieldKey, col] of bioMap) {
    if (fields[fieldKey] != null && await tableHasColumns(query, profileTable, [col])) {
      sets.push(`${col} = ?`);
      params.push(clean(fields[fieldKey]) || null);
    }
  }
  if (!sets.length) return 0;
  sets.push("updated_at = NOW()");
  return safeUpdate(
    query,
    `UPDATE ${profileTable} SET ${sets.join(", ")} WHERE institution_id = ? AND id = ?`,
    [...params, institutionId, profileId]
  );
}

async function updateUserIdentity(query, institutionId, userId, fields = {}) {
  if (!userId) return 0;
  const sets = [];
  const params = [];
  if (fields.full_name != null) {
    sets.push("full_name = ?");
    params.push(clean(fields.full_name));
  }
  if (fields.email != null) {
    sets.push("email = ?");
    params.push(clean(fields.email) || null);
  }
  if (fields.phone != null) {
    sets.push("phone = ?");
    params.push(clean(fields.phone) || null);
  }
  if (!sets.length) return 0;
  return safeUpdate(
    query,
    `UPDATE users SET ${sets.join(", ")} WHERE institution_id = ? AND id = ?`,
    [...params, institutionId, userId]
  );
}

async function propagateDenormalizedStaffName(query, institutionId, {
  userId,
  profileId,
  oldName,
  newName
}) {
  const canonical = clean(newName);
  const previous = clean(oldName);
  if (!canonical) return { updated: 0 };

  let updated = 0;
  const authTables = [
    { table: "exam_entry_authorizations", column: "staff_name" },
    { table: "exam_marking_authorizations", column: "staff_name" }
  ];

  for (const { table, column } of authTables) {
    if (!(await tableHasColumns(query, table, [column]))) continue;
    if (userId && (await tableHasColumns(query, table, ["user_id"]))) {
      updated += await safeUpdate(
        query,
        `UPDATE ${table}
         SET ${column} = ?, updated_at = NOW()
         WHERE institution_id = ? AND user_id = ?`,
        [canonical, institutionId, userId]
      );
    }
    if (previous) {
      updated += await safeUpdate(
        query,
        `UPDATE ${table}
         SET ${column} = ?, user_id = COALESCE(NULLIF(user_id, 0), ?), updated_at = NOW()
         WHERE institution_id = ?
           AND LOWER(TRIM(${column})) = LOWER(?)
           AND (? IS NULL OR user_id IS NULL OR user_id = 0 OR user_id = ?)`,
        [canonical, userId || null, institutionId, previous, userId || null, userId || null]
      );
    }
  }

  if (profileId) {
    updated += await safeUpdate(
      query,
      `UPDATE staff_lesson_allocations
       SET teacher_name = ?, updated_at = NOW()
       WHERE institution_id = ? AND teacher_profile_id = ?`,
      [canonical, institutionId, profileId]
    );
    updated += await safeUpdate(
      query,
      `UPDATE teacher_timetable
       SET teacher_name = ?, updated_at = NOW()
       WHERE institution_id = ? AND teacher_profile_id = ?`,
      [canonical, institutionId, profileId]
    );
  }

  if (previous) {
    updated += await safeUpdate(
      query,
      `UPDATE staff_lesson_allocations
       SET teacher_name = ?, updated_at = NOW()
       WHERE institution_id = ? AND LOWER(TRIM(teacher_name)) = LOWER(?)`,
      [canonical, institutionId, previous]
    );
    updated += await safeUpdate(
      query,
      `UPDATE teacher_timetable
       SET teacher_name = ?, updated_at = NOW()
       WHERE institution_id = ? AND LOWER(TRIM(teacher_name)) = LOWER(?)`,
      [canonical, institutionId, previous]
    );
  }

  if (previous) {
    updated += await safeUpdate(
      query,
      `UPDATE finance_payroll_records
       SET staff_name = ?
       WHERE institution_id = ? AND LOWER(TRIM(staff_name)) = LOWER(?)`,
      [canonical, institutionId, previous]
    );
  }

  return { updated };
}

async function syncFromUserRegistry(query, institutionId, { userId, previous = {}, updates = {} }) {
  const user = await loadUser(query, institutionId, userId);
  if (!user) return { synced: false, reason: "user_not_found" };

  const oldName = clean(previous.full_name || user.full_name);
  const newName = clean(updates.full_name ?? user.full_name);
  const email = updates.email != null ? clean(updates.email) : clean(user.email);
  const phone = updates.phone != null ? clean(updates.phone) : clean(user.phone);
  const bioProfile = updates.bioProfile && typeof updates.bioProfile === "object" ? updates.bioProfile : {};
  const mergedUser = { ...user, full_name: newName, email, phone, bioProfile };

  const ensuredProfile = await ensureBioProfileForUser(query, institutionId, mergedUser);
  const profileTable = profileTableForUserRole(user.role);

  const teacherProfile =
    profileTable === "teacher_profiles"
      ? ((await findProfileForUser(query, institutionId, mergedUser, "teacher_profiles")) ||
        (ensuredProfile && profileTable === "teacher_profiles" ? ensuredProfile : null))
      : null;
  const supportProfile =
    profileTable === "non_teaching_staff_profiles"
      ? ((await findProfileForUser(query, institutionId, mergedUser, "non_teaching_staff_profiles")) ||
        (ensuredProfile && profileTable === "non_teaching_staff_profiles" ? ensuredProfile : null))
      : null;
  const bomProfile =
    profileTable === "bom_profiles"
      ? ((await findProfileForUser(query, institutionId, mergedUser, "bom_profiles")) ||
        (ensuredProfile && profileTable === "bom_profiles" ? ensuredProfile : null))
      : null;
  const paProfile =
    profileTable === "pa_profiles"
      ? ((await findProfileForUser(query, institutionId, mergedUser, "pa_profiles")) ||
        (ensuredProfile && profileTable === "pa_profiles" ? ensuredProfile : null))
      : null;
  const spProfile =
    profileTable === "service_provider_profiles"
      ? ((await findProfileForUser(query, institutionId, mergedUser, "service_provider_profiles")) ||
        (ensuredProfile && profileTable === "service_provider_profiles" ? ensuredProfile : null))
      : null;

  const bioFields = {
    full_name: newName,
    email,
    phone,
    user_id: userId,
    category: bioProfile.category || resolveTeacherCategoryFromUser(mergedUser, teacherProfile),
    ...bioProfile
  };

  if (teacherProfile?.id) {
    await updateProfileIdentity(query, institutionId, "teacher_profiles", teacherProfile.id, bioFields);
    await linkProfileToUser(query, institutionId, "teacher_profiles", teacherProfile.id, userId);
  }
  if (supportProfile?.id) {
    await updateProfileIdentity(query, institutionId, "non_teaching_staff_profiles", supportProfile.id, bioFields);
    await linkProfileToUser(query, institutionId, "non_teaching_staff_profiles", supportProfile.id, userId);
  }
  if (bomProfile?.id) {
    await updateProfileIdentity(query, institutionId, "bom_profiles", bomProfile.id, bioFields);
    await linkProfileToUser(query, institutionId, "bom_profiles", bomProfile.id, userId);
  }
  if (paProfile?.id) {
    await updateProfileIdentity(query, institutionId, "pa_profiles", paProfile.id, bioFields);
    await linkProfileToUser(query, institutionId, "pa_profiles", paProfile.id, userId);
  }
  if (spProfile?.id) {
    await updateProfileIdentity(query, institutionId, "service_provider_profiles", spProfile.id, bioFields);
    await linkProfileToUser(query, institutionId, "service_provider_profiles", spProfile.id, userId);
  }

  await propagateDenormalizedStaffName(query, institutionId, {
    userId,
    profileId: teacherProfile?.id || supportProfile?.id || bomProfile?.id || paProfile?.id || spProfile?.id || null,
    oldName,
    newName
  });

  return {
    synced: true,
    user_id: userId,
    full_name: newName,
    teacher_profile_id: teacherProfile?.id || null,
    support_profile_id: supportProfile?.id || null,
    bom_profile_id: bomProfile?.id || null,
    pa_profile_id: paProfile?.id || null,
    service_provider_profile_id: spProfile?.id || null,
    created_profile_id: ensuredProfile?.id || null,
    created_profile_table: ensuredProfile ? profileTableForUserRole(user.role) : null
  };
}

async function syncFromBioProfile(query, institutionId, { profileId, profileTable, previous = {}, updates = {} }) {
  const rows = await query(
    `SELECT * FROM ${profileTable} WHERE institution_id = ? AND id = ? LIMIT 1`,
    [institutionId, profileId]
  ).catch(() => []);
  const current = rows[0] || previous;
  if (!current) return { synced: false, reason: "profile_not_found" };

  const oldName = clean(previous.full_name || current.full_name);
  const newName = clean(updates.full_name ?? current.full_name);
  const email = updates.email_address != null ? clean(updates.email_address) : clean(current.email_address);
  const phone = updates.phone_number != null ? clean(updates.phone_number) : clean(current.phone_number);
  const category = updates.category != null ? clean(updates.category) : clean(current.category);

  const user = await findUserForProfile(query, institutionId, { ...current, ...updates, id: profileId }, profileTable);

  if (user?.id) {
    await updateUserIdentity(query, institutionId, user.id, {
      full_name: newName,
      email,
      phone
    });
    await linkProfileToUser(query, institutionId, profileTable, profileId, user.id);
  }

  if (profileTable === "teacher_profiles" && category) {
    await updateProfileIdentity(query, institutionId, profileTable, profileId, { category });
  }

  await propagateDenormalizedStaffName(query, institutionId, {
    userId: user?.id || Number(current.user_id || 0) || null,
    profileId: profileTable === "teacher_profiles" ? profileId : null,
    oldName,
    newName
  });

  return {
    synced: true,
    profile_id: profileId,
    profile_table: profileTable,
    user_id: user?.id || Number(current.user_id || 0) || null,
    full_name: newName
  };
}

async function resolveCanonicalStaffName(query, institutionId, { userId, staffName }) {
  const uid = Number(userId || 0);
  if (uid) {
    const user = await loadUser(query, institutionId, uid);
    if (user?.full_name) return { user_id: uid, staff_name: clean(user.full_name) };
  }
  const name = clean(staffName);
  if (!name) return { user_id: uid || null, staff_name: "" };

  const user = await query(
    `SELECT id, full_name FROM users
     WHERE institution_id = ? AND LOWER(TRIM(full_name)) = LOWER(?)
     LIMIT 1`,
    [institutionId, name]
  ).catch(() => []);
  if (user[0]) {
    return { user_id: Number(user[0].id), staff_name: clean(user[0].full_name) };
  }

  const teacher = await query(
    `SELECT id, user_id, full_name FROM teacher_profiles
     WHERE institution_id = ? AND LOWER(TRIM(full_name)) = LOWER(?)
     LIMIT 1`,
    [institutionId, name]
  ).catch(() => []);
  if (teacher[0]) {
    const linkedUserId = Number(teacher[0].user_id || 0);
    if (linkedUserId) {
      const linked = await loadUser(query, institutionId, linkedUserId);
      if (linked?.full_name) {
        return { user_id: linkedUserId, staff_name: clean(linked.full_name) };
      }
    }
    return { user_id: linkedUserId || null, staff_name: clean(teacher[0].full_name) };
  }

  return { user_id: uid || null, staff_name: name };
}

async function syncAllProfilesFromUserRegistry(query, institutionId) {
  const instId = Number(institutionId || 0);
  if (!instId) return { synced: 0, skipped: 0 };

  const users = await query(
    `SELECT id, institution_id, full_name, email, phone, role
     FROM users
     WHERE institution_id = ? AND is_active = 1
       AND role NOT IN ('SUPER_SYSTEM_DEVELOPER','SYSTEM_DEVELOPER','SYSTEM_ADMINISTRATOR','ADMIN','MOD','TSC')
     ORDER BY id ASC`,
    [instId]
  ).catch(() => []);

  let synced = 0;
  for (const user of users) {
    // eslint-disable-next-line no-await-in-loop
    const result = await syncFromUserRegistry(query, instId, { userId: user.id }).catch(() => null);
    if (result?.synced) synced += 1;
  }
  return { synced, skipped: Math.max(0, users.length - synced) };
}

async function enrichTeacherRowsFromRegistry(query, institutionId, rows = []) {
  const instId = Number(institutionId || 0);
  if (!instId || !Array.isArray(rows) || !rows.length) return rows;

  const userIds = rows.map((r) => Number(r.user_id || 0)).filter(Boolean);
  const usersById = new Map();
  if (userIds.length) {
    const placeholders = userIds.map(() => "?").join(", ");
    const userRows = await query(
      `SELECT id, full_name, email, phone, username, role
       FROM users WHERE institution_id = ? AND id IN (${placeholders})`,
      [instId, ...userIds]
    ).catch(() => []);
    userRows.forEach((u) => usersById.set(Number(u.id), u));
  }

  return rows.map((row) => {
    const user = usersById.get(Number(row.user_id || 0));
    if (!user) return row;
    return {
      ...row,
      full_name: user.full_name || row.full_name,
      email_address: user.email || row.email_address,
      phone_number: user.phone || row.phone_number,
      user_role: user.role || row.user_role || null,
      registry_role: user.role || row.registry_role || null
    };
  });
}

module.exports = {
  syncFromUserRegistry,
  syncFromBioProfile,
  syncAllProfilesFromUserRegistry,
  enrichTeacherRowsFromRegistry,
  ensureBioProfileForUser,
  resolveStaffContactEmail,
  resolveCanonicalStaffName,
  findUserForProfile,
  findProfileForUser,
  linkProfileToUser,
  propagateDenormalizedStaffName,
  namesEqual,
  isTpVlUserRole,
  isTpVlTeacherProfile,
  resolveTeacherCategoryFromUser
};
