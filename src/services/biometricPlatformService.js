"use strict";

const {
  encryptVector,
  decryptVector,
  cosineSimilarity,
  matchScoreToConfidence
} = require("./biometricCryptoService");
const {
  evaluateClockWindow,
  formatClockDisplayWithMs,
  formatEventTimeWithMs,
  getActiveClockSchedule,
  getTodayClockState,
  hasApprovedLateClockIn
} = require("./staffClockWindowService");

const ENROLLMENT_STEPS = [
  { key: "front", label: "Front", templateType: "face_front", hint: "Look straight at the camera with good lighting" }
];

const LIVENESS_CHALLENGES = [
  "Blink Once",
  "Blink Twice",
  "Turn Left",
  "Turn Right",
  "Look Up",
  "Look Down",
  "Smile Slightly",
  "Move Closer",
  "Move Back"
];

const QUALITY_THRESHOLD = Number(process.env.BIOMETRIC_QUALITY_THRESHOLD || 40);
const MATCH_THRESHOLD = Number(process.env.BIOMETRIC_MATCH_THRESHOLD || 0.95);
const MATCH_THRESHOLD_HIGH = Number(process.env.BIOMETRIC_MATCH_THRESHOLD_HIGH || 0.97);
const MATCH_THRESHOLD_ULTRA = Number(process.env.BIOMETRIC_MATCH_THRESHOLD_ULTRA || 0.99);
const MFA_THRESHOLD = Number(process.env.BIOMETRIC_MFA_THRESHOLD || 0.72);
const DUPLICATE_THRESHOLD = Number(process.env.BIOMETRIC_DUPLICATE_THRESHOLD || 0.78);

function clean(v) {
  if (v == null) return "";
  return String(v).trim();
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

async function ensureBiometricTables(query) {
  const ddl = [
    `CREATE TABLE IF NOT EXISTS biometric_profiles (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      person_type VARCHAR(40) NOT NULL,
      person_id VARCHAR(64) NOT NULL,
      person_ref VARCHAR(64) NULL,
      full_name VARCHAR(255) NOT NULL,
      role VARCHAR(128) NULL,
      department VARCHAR(128) NULL,
      staff_number VARCHAR(64) NULL,
      tsc_number VARCHAR(64) NULL,
      national_id VARCHAR(64) NULL,
      enrollment_status ENUM('none','pending','partial','enrolled','suspended','revoked') DEFAULT 'none',
      enrollment_date DATETIME NULL,
      quality_score DECIMAL(5,2) DEFAULT 0,
      confidence_score DECIMAL(5,2) DEFAULT 0,
      consent_given TINYINT(1) DEFAULT 0,
      consent_at DATETIME NULL,
      retention_policy VARCHAR(64) DEFAULT 'standard_7y',
      last_verification_at DATETIME NULL,
      last_attendance_verification_at DATETIME NULL,
      twin_risk_flag TINYINT(1) DEFAULT 0,
      twin_risk_notes TEXT NULL,
      device_trust_json JSON NULL,
      metadata_json JSON NULL,
      deleted_at DATETIME NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_bio_profile_person (institution_id, person_type, person_id),
      KEY idx_bio_profile_inst (institution_id)
    )`,
    `CREATE TABLE IF NOT EXISTS biometric_templates (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      profile_id BIGINT UNSIGNED NOT NULL,
      institution_id BIGINT UNSIGNED NOT NULL,
      template_type VARCHAR(40) NOT NULL,
      step_key VARCHAR(32) NULL,
      encrypted_vector MEDIUMBLOB NOT NULL,
      vector_dim INT DEFAULT 128,
      iv VARCHAR(32) NOT NULL,
      auth_tag VARCHAR(32) NOT NULL,
      landmarks_json JSON NULL,
      quality_score DECIMAL(5,2) DEFAULT 0,
      liveness_score DECIMAL(5,2) DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      KEY idx_bio_tpl_profile (profile_id)
    )`,
    `CREATE TABLE IF NOT EXISTS biometric_verifications (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      profile_id BIGINT UNSIGNED NULL,
      verification_type VARCHAR(40) NOT NULL,
      verification_method VARCHAR(40) DEFAULT 'face',
      match_score DECIMAL(6,4) DEFAULT 0,
      confidence_score DECIMAL(5,2) DEFAULT 0,
      liveness_score DECIMAL(5,2) DEFAULT 0,
      quality_score DECIMAL(5,2) DEFAULT 0,
      mfa_required TINYINT(1) DEFAULT 0,
      mfa_method VARCHAR(40) NULL,
      mfa_passed TINYINT(1) DEFAULT 0,
      device_id VARCHAR(128) NULL,
      browser_fingerprint VARCHAR(255) NULL,
      ip_address VARCHAR(64) NULL,
      geofence_valid TINYINT(1) DEFAULT 1,
      location_json JSON NULL,
      risk_score DECIMAL(5,2) DEFAULT 0,
      fraud_flags_json JSON NULL,
      status VARCHAR(32) DEFAULT 'pending',
      verified_at DATETIME NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      KEY idx_bio_verif_inst (institution_id, created_at)
    )`,
    `CREATE TABLE IF NOT EXISTS biometric_verification_logs (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      verification_id BIGINT UNSIGNED NOT NULL,
      institution_id BIGINT UNSIGNED NOT NULL,
      log_level VARCHAR(16) DEFAULT 'info',
      event_code VARCHAR(64) NOT NULL,
      message VARCHAR(512) NULL,
      payload_json JSON NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      KEY idx_bio_vlog_verif (verification_id)
    )`,
    `CREATE TABLE IF NOT EXISTS biometric_attendance (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      staff_id VARCHAR(64) NULL,
      staff_number VARCHAR(64) NULL,
      tsc_number VARCHAR(64) NULL,
      national_id VARCHAR(64) NULL,
      full_name VARCHAR(255) NOT NULL,
      role VARCHAR(128) NULL,
      department VARCHAR(128) NULL,
      verification_method VARCHAR(40) DEFAULT 'face',
      verification_score DECIMAL(6,4) DEFAULT 0,
      clock_in_time DATETIME NULL,
      clock_out_time DATETIME NULL,
      hours_worked DECIMAL(6,2) DEFAULT 0,
      attendance_status VARCHAR(32) DEFAULT 'Present',
      device_name VARCHAR(128) NULL,
      browser VARCHAR(255) NULL,
      ip_address VARCHAR(64) NULL,
      location VARCHAR(255) NULL,
      photo_snapshot VARCHAR(512) NULL,
      profile_id BIGINT UNSIGNED NULL,
      verification_id BIGINT UNSIGNED NULL,
      session_id BIGINT UNSIGNED NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_bio_att_inst_date (institution_id, clock_in_time)
    )`,
    `CREATE TABLE IF NOT EXISTS attendance_records (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      profile_id BIGINT UNSIGNED NULL,
      person_type VARCHAR(40) NULL,
      person_id VARCHAR(64) NULL,
      attendance_date DATE NOT NULL,
      clock_in_time DATETIME NULL,
      clock_out_time DATETIME NULL,
      hours_worked DECIMAL(6,2) DEFAULT 0,
      status VARCHAR(32) DEFAULT 'Absent',
      verification_method VARCHAR(40) NULL,
      source VARCHAR(40) DEFAULT 'biometric',
      metadata_json JSON NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_att_rec_inst_date (institution_id, attendance_date)
    )`,
    `CREATE TABLE IF NOT EXISTS attendance_sessions (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      session_date DATE NOT NULL,
      shift_code VARCHAR(32) NULL,
      opened_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      closed_at DATETIME NULL,
      status VARCHAR(32) DEFAULT 'open',
      metadata_json JSON NULL,
      KEY idx_att_sess_inst (institution_id, session_date)
    )`,
    `CREATE TABLE IF NOT EXISTS biometric_audit_logs (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      action_code VARCHAR(64) NOT NULL,
      entity_type VARCHAR(64) NULL,
      entity_id BIGINT UNSIGNED NULL,
      profile_id BIGINT UNSIGNED NULL,
      actor_user_id VARCHAR(100) NULL,
      actor_name VARCHAR(255) NULL,
      summary VARCHAR(512) NULL,
      payload_json JSON NULL,
      ip_address VARCHAR(64) NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      KEY idx_bio_audit_inst (institution_id, created_at)
    )`,
    `CREATE TABLE IF NOT EXISTS attendance_exceptions (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      attendance_record_id BIGINT UNSIGNED NULL,
      exception_type VARCHAR(64) NOT NULL,
      reason TEXT NULL,
      override_by VARCHAR(255) NULL,
      override_at DATETIME NULL,
      status VARCHAR(32) DEFAULT 'Pending',
      audit_json JSON NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      KEY idx_att_exc_inst (institution_id, status)
    )`,
    `CREATE TABLE IF NOT EXISTS attendance_devices (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      device_id VARCHAR(128) NOT NULL,
      device_name VARCHAR(255) NULL,
      browser VARCHAR(255) NULL,
      os_info VARCHAR(128) NULL,
      trusted TINYINT(1) DEFAULT 0,
      last_seen_at DATETIME NULL,
      fingerprint_hash VARCHAR(128) NULL,
      metadata_json JSON NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_att_dev (institution_id, device_id)
    )`,
    `CREATE TABLE IF NOT EXISTS attendance_geofences (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      geofence_name VARCHAR(128) NOT NULL,
      center_lat DECIMAL(10,7) NOT NULL,
      center_lng DECIMAL(10,7) NOT NULL,
      radius_m INT DEFAULT 500,
      active TINYINT(1) DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      KEY idx_att_geo_inst (institution_id, active)
    )`
  ];
  for (const sql of ddl) await query(sql);
}

async function bioAudit(query, institutionId, user, action, entityType, entityId, profileId, summary, payload, ip) {
  await query(
    `INSERT INTO biometric_audit_logs (institution_id, action_code, entity_type, entity_id, profile_id, actor_user_id, actor_name, summary, payload_json, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      institutionId,
      action,
      entityType || null,
      entityId || null,
      profileId || null,
      user?.id || null,
      user?.name || user?.username || null,
      summary || "",
      payload ? JSON.stringify(payload) : null,
      ip || null
    ]
  ).catch(() => null);
}

async function getOrCreateProfile(query, institutionId, payload = {}) {
  const personType = clean(payload.person_type || "teacher");
  const personId = clean(payload.person_id);
  if (!personId) throw new Error("person_id is required.");

  const existing = await query(
    `SELECT * FROM biometric_profiles WHERE institution_id = ? AND person_type = ? AND person_id = ? AND deleted_at IS NULL LIMIT 1`,
    [institutionId, personType, personId]
  );
  if (existing[0]) return existing[0];

  const ins = await query(
    `INSERT INTO biometric_profiles
     (institution_id, person_type, person_id, person_ref, full_name, role, department, staff_number, tsc_number, national_id, enrollment_status, consent_given, consent_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, NOW())`,
    [
      institutionId,
      personType,
      personId,
      clean(payload.person_ref) || personId,
      clean(payload.full_name) || "Unknown",
      clean(payload.role) || null,
      clean(payload.department) || null,
      clean(payload.staff_number) || null,
      clean(payload.tsc_number) || null,
      clean(payload.national_id) || null,
      payload.consent_given ? 1 : 0
    ]
  );
  const rows = await query(`SELECT * FROM biometric_profiles WHERE id = ? LIMIT 1`, [ins.insertId]);
  return rows[0];
}

async function loadProfileTemplates(query, institutionId, profileId) {
  const rows = await query(
    `SELECT id, template_type, step_key, encrypted_vector, iv, auth_tag, vector_dim, quality_score, liveness_score
     FROM biometric_templates WHERE institution_id = ? AND profile_id = ? ORDER BY id ASC`,
    [institutionId, profileId]
  );
  return rows.map((r) => ({
    ...r,
    vector: decryptVector(r.encrypted_vector, r.iv, r.auth_tag)
  }));
}

async function loadAllEnrolledTemplates(query, institutionId, excludeProfileId = null) {
  let sql = `SELECT t.id, t.profile_id, t.template_type, t.encrypted_vector, t.iv, t.auth_tag, p.full_name, p.person_type, p.person_id, p.institution_id
             FROM biometric_templates t
             INNER JOIN biometric_profiles p ON p.id = t.profile_id
             WHERE p.enrollment_status = 'enrolled' AND p.deleted_at IS NULL AND t.template_type = 'composite'`;
  const params = [];
  if (institutionId) {
    sql += ` AND t.institution_id = ?`;
    params.push(institutionId);
  }
  if (excludeProfileId) {
    sql += ` AND t.profile_id != ?`;
    params.push(excludeProfileId);
  }
  const rows = await query(sql, params);
  return rows.map((r) => ({
    ...r,
    vector: decryptVector(r.encrypted_vector, r.iv, r.auth_tag)
  }));
}

function twinRiskLevel(similarity = 0) {
  if (similarity >= DUPLICATE_THRESHOLD) return { level: "Very High Risk", score: 95, requires_secondary: true };
  if (similarity >= DUPLICATE_THRESHOLD - 0.06) return { level: "High Risk", score: 82, requires_secondary: true };
  if (similarity >= DUPLICATE_THRESHOLD - 0.12) return { level: "Medium Risk", score: 58, requires_secondary: false };
  if (similarity >= DUPLICATE_THRESHOLD - 0.18) return { level: "Low Risk", score: 28, requires_secondary: false };
  return { level: "Low Risk", score: 10, requires_secondary: false };
}

async function checkDuplicateFace(query, institutionId, vector, excludeProfileId = null, scope = "imis") {
  const templates =
    scope === "institution"
      ? await loadAllEnrolledTemplates(query, institutionId, excludeProfileId)
      : await loadAllEnrolledTemplates(query, null, excludeProfileId);
  let best = null;
  for (const t of templates) {
    const sim = cosineSimilarity(vector, t.vector);
    if (!best || sim > best.similarity) {
      best = {
        similarity: sim,
        match_score: Math.round(sim * 10000) / 100,
        profile_id: t.profile_id,
        full_name: t.full_name,
        person_type: t.person_type,
        person_id: t.person_id,
        institution_id: t.institution_id,
        template_type: t.template_type
      };
    }
  }
  if (best && best.similarity >= DUPLICATE_THRESHOLD) {
    return {
      duplicate: true,
      match: best,
      similarity: best.match_score,
      match_name: best.full_name,
      existing_name: best.full_name,
      warning: `Possible duplicate biometric detected (${best.match_score}% match) with ${best.full_name}. Administrator review required.`
    };
  }
  const twin = twinRiskLevel(best?.similarity || 0);
  if (best && twin.requires_secondary) {
    return {
      duplicate: false,
      twin_risk: true,
      twin_risk_score: twin.score,
      twin_risk_level: twin.level,
      match: best,
      similarity: best.match_score,
      warning: `Twin-risk (${twin.level}) — secondary verification required during attendance.`
    };
  }
  return { duplicate: false, twin_risk: false, twin_risk_score: twin.score, twin_risk_level: twin.level };
}

async function saveEnrollmentStep(query, institutionId, profile, stepPayload = {}) {
  const stepKey = clean(stepPayload.step_key);
  const stepDef = ENROLLMENT_STEPS.find((s) => s.key === stepKey);
  if (!stepDef) throw new Error("Invalid enrollment step.");

  const vector = stepPayload.embedding || stepPayload.vector;
  if (!Array.isArray(vector) || vector.length < 8) throw new Error("Valid face embedding vector required.");

  const quality = Number(stepPayload.quality_score || 0);
  const liveness = Number(stepPayload.liveness_score || 0);
  if (quality < QUALITY_THRESHOLD) {
    throw new Error(
      `Capture quality too low (${quality}%) — minimum ${QUALITY_THRESHOLD}%. Improve lighting, center face, and retry.`
    );
  }
  if (stepPayload.multiple_faces) throw new Error("Multiple faces detected — only one person may enroll.");
  if (stepPayload.face_covered) throw new Error("Face appears covered or obstructed.");
  if (stepPayload.eyes_hidden) throw new Error("Eyes must be visible for enrollment.");

  const dup = await checkDuplicateFace(query, institutionId, vector, profile.id, "imis");
  if (dup.duplicate) throw new Error(dup.warning);

  const enc = encryptVector(vector);
  await query(
    `DELETE FROM biometric_templates WHERE profile_id = ? AND step_key = ?`,
    [profile.id, stepKey]
  );
  await query(
    `INSERT INTO biometric_templates
     (profile_id, institution_id, template_type, step_key, encrypted_vector, vector_dim, iv, auth_tag, landmarks_json, quality_score, liveness_score)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      profile.id,
      institutionId,
      stepDef.templateType,
      stepKey,
      enc.encrypted_vector,
      enc.vector_dim,
      enc.iv,
      enc.auth_tag,
      stepPayload.landmarks ? JSON.stringify(stepPayload.landmarks) : null,
      quality,
      liveness
    ]
  );

  const stepCount = await query(
    `SELECT COUNT(*) total FROM biometric_templates WHERE profile_id = ?`,
    [profile.id]
  );
  const totalSteps = Number(stepCount[0]?.total || 0);
  const avgQuality = await query(
    `SELECT AVG(quality_score) avg_q FROM biometric_templates WHERE profile_id = ?`,
    [profile.id]
  );
  const avgQ = Number(avgQuality[0]?.avg_q || quality);

  await query(
    `UPDATE biometric_profiles SET enrollment_status = ?, quality_score = ?, twin_risk_flag = ?, twin_risk_notes = ?, metadata_json = ?, updated_at = NOW() WHERE id = ?`,
    [
      totalSteps >= ENROLLMENT_STEPS.length ? "enrolled" : "partial",
      Math.round(avgQ * 100) / 100,
      dup.twin_risk ? 1 : 0,
      dup.warning || null,
      JSON.stringify({
        twin_risk_score: dup.twin_risk_score || 0,
        twin_risk_level: dup.twin_risk_level || "Low Risk",
        enrollment_operator: clean(stepPayload.enrollment_operator) || null,
        enrollment_device: clean(stepPayload.enrollment_device) || null,
        enrollment_ip: clean(stepPayload.enrollment_ip) || null,
        template_version: "v2-7angle"
      }),
      profile.id
    ]
  );

  return {
    step: stepKey,
    steps_completed: totalSteps,
    steps_total: ENROLLMENT_STEPS.length,
    quality_score: avgQ,
    twin_risk: dup.twin_risk || false,
    twin_risk_score: dup.twin_risk_score || 0,
    twin_risk_level: dup.twin_risk_level || "Low Risk",
    twin_warning: dup.warning || null,
    enrollment_status: totalSteps >= ENROLLMENT_STEPS.length ? "enrolled" : "partial"
  };
}

async function clearEnrollmentStep(query, institutionId, profileId, stepKey = null) {
  const profileRows = await query(
    `SELECT id FROM biometric_profiles WHERE id = ? AND institution_id = ? AND deleted_at IS NULL LIMIT 1`,
    [profileId, institutionId]
  );
  if (!profileRows[0]) return { error: "Profile not found.", status: 404 };

  if (stepKey) {
    await query(
      `DELETE FROM biometric_templates WHERE profile_id = ? AND institution_id = ? AND step_key = ?`,
      [profileId, institutionId, clean(stepKey)]
    );
  } else {
    await query(
      `DELETE FROM biometric_templates WHERE profile_id = ? AND institution_id = ? AND template_type != 'composite'`,
      [profileId, institutionId]
    );
    await query(`DELETE FROM biometric_templates WHERE profile_id = ? AND template_type = 'composite'`, [profileId]);
  }

  const remaining = await query(
    `SELECT COUNT(*) total FROM biometric_templates WHERE profile_id = ? AND template_type != 'composite'`,
    [profileId]
  );
  const total = Number(remaining[0]?.total || 0);
  const avgQuality = await query(
    `SELECT AVG(quality_score) avg_q FROM biometric_templates WHERE profile_id = ? AND template_type != 'composite'`,
    [profileId]
  );
  const avgQ = Number(avgQuality[0]?.avg_q || 0);
  await query(
    `UPDATE biometric_profiles SET enrollment_status = ?, quality_score = ?, updated_at = NOW() WHERE id = ? AND institution_id = ?`,
    [total >= ENROLLMENT_STEPS.length ? "enrolled" : total > 0 ? "partial" : "none", Math.round(avgQ * 100) / 100, profileId, institutionId]
  );

  return {
    cleared: true,
    step_key: stepKey || "all",
    steps_remaining: total,
    enrollment_status: total >= ENROLLMENT_STEPS.length ? "enrolled" : total > 0 ? "partial" : "none"
  };
}

async function completeEnrollment(query, institutionId, profileId) {
  const templates = await query(`SELECT COUNT(*) total FROM biometric_templates WHERE profile_id = ?`, [profileId]);
  const count = Number(templates[0]?.total || 0);
  if (count < ENROLLMENT_STEPS.length) {
    throw new Error(`Enrollment incomplete — ${count}/${ENROLLMENT_STEPS.length} steps captured.`);
  }

  const vectors = await loadProfileTemplates(query, institutionId, profileId);
  const composite = [];
  for (let i = 0; i < vectors[0].vector.length; i += 1) {
    let sum = 0;
    for (const v of vectors) sum += Number(v.vector[i] || 0);
    composite.push(sum / vectors.length);
  }
  const enc = encryptVector(composite);
  await query(`DELETE FROM biometric_templates WHERE profile_id = ? AND template_type = 'composite'`, [profileId]);
  await query(
    `INSERT INTO biometric_templates (profile_id, institution_id, template_type, step_key, encrypted_vector, vector_dim, iv, auth_tag, quality_score)
     VALUES (?, ?, 'composite', 'composite', ?, ?, ?, ?, ?)`,
    [profileId, institutionId, enc.encrypted_vector, enc.vector_dim, enc.iv, enc.auth_tag, 90]
  );

  const avgConf = matchScoreToConfidence(0.85);
  await query(
    `UPDATE biometric_profiles SET enrollment_status = 'enrolled', enrollment_date = NOW(), confidence_score = ?, updated_at = NOW() WHERE id = ?`,
    [avgConf, profileId]
  );
  await query(
    `DELETE FROM biometric_templates WHERE profile_id = ? AND template_type != 'composite'`,
    [profileId]
  );
  return { enrollment_status: "enrolled", confidence_score: avgConf, template_version: "v2-7angle-composite" };
}

function averageMatchScore(probeVector, templates = []) {
  if (!templates.length) return 0;
  let sum = 0;
  for (const t of templates) sum += cosineSimilarity(probeVector, t.vector);
  return sum / templates.length;
}

async function verifyFace(query, institutionId, payload = {}) {
  const vector = payload.embedding || payload.vector;
  if (!Array.isArray(vector) || vector.length < 8) throw new Error("Face embedding required for verification.");

  let profile = null;
  if (payload.profile_id) {
    const rows = await query(
      `SELECT * FROM biometric_profiles WHERE id = ? AND institution_id = ? AND deleted_at IS NULL LIMIT 1`,
      [payload.profile_id, institutionId]
    );
    profile = rows[0];
  } else if (payload.person_type && payload.person_id) {
    const rows = await query(
      `SELECT * FROM biometric_profiles WHERE institution_id = ? AND person_type = ? AND person_id = ? AND deleted_at IS NULL LIMIT 1`,
      [institutionId, clean(payload.person_type), clean(payload.person_id)]
    );
    profile = rows[0];
  } else if (payload.staff_number || payload.username) {
    const ref = clean(payload.staff_number || payload.username);
    const rows = await query(
      `SELECT * FROM biometric_profiles WHERE institution_id = ? AND (staff_number = ? OR person_ref = ? OR full_name LIKE ?) AND enrollment_status = 'enrolled' AND deleted_at IS NULL LIMIT 5`,
      [institutionId, ref, ref, `%${ref}%`]
    );
    if (rows.length === 1) profile = rows[0];
    else if (rows.length > 1) {
      let best = null;
      for (const r of rows) {
        const tpls = await loadProfileTemplates(query, institutionId, r.id);
        const composite = tpls.find((t) => t.template_type === "composite") || tpls[0];
        if (!composite) continue;
        const sim = cosineSimilarity(vector, composite.vector);
        if (!best || sim > best.sim) best = { profile: r, sim };
      }
      profile = best?.profile || null;
    }
  }

  if (!profile) {
    const allTemplates = await loadAllEnrolledTemplates(query, institutionId);
    let bestMatch = null;
    for (const t of allTemplates) {
      const sim = cosineSimilarity(vector, t.vector);
      if (!bestMatch || sim > bestMatch.sim) {
        bestMatch = { profile_id: t.profile_id, sim, full_name: t.full_name };
      }
    }
    if (bestMatch && bestMatch.sim >= MATCH_THRESHOLD) {
      const rows = await query(`SELECT * FROM biometric_profiles WHERE id = ? LIMIT 1`, [bestMatch.profile_id]);
      profile = rows[0];
    }
  }

  const liveness = Number(payload.liveness_score || 0);
  const quality = Number(payload.quality_score || 0);
  let matchScore = 0;
  if (profile) {
    const tpls = await loadProfileTemplates(query, institutionId, profile.id);
    const composite = tpls.find((t) => t.template_type === "composite");
    matchScore = composite ? cosineSimilarity(vector, composite.vector) : averageMatchScore(vector, tpls);
  }

  const confidence = matchScoreToConfidence(matchScore);
  const securityMode = clean(payload.security_mode || process.env.BIOMETRIC_SECURITY_MODE || "standard").toLowerCase();
  const threshold =
    securityMode === "ultra"
      ? MATCH_THRESHOLD_ULTRA
      : securityMode === "high"
        ? MATCH_THRESHOLD_HIGH
        : MATCH_THRESHOLD;
  let verified = profile && matchScore >= threshold && liveness >= 40 && quality >= QUALITY_THRESHOLD;
  const expectedProfileId = Number(payload.profile_id || payload.expected_profile_id || 0);
  if (expectedProfileId && profile && Number(profile.id) !== expectedProfileId) {
    verified = false;
  }
  const mfaRequired = verified && (confidence < MFA_THRESHOLD * 100 / 100 || profile.twin_risk_flag);

  const ins = await query(
    `INSERT INTO biometric_verifications
     (institution_id, profile_id, verification_type, verification_method, match_score, confidence_score, liveness_score, quality_score,
      mfa_required, device_id, browser_fingerprint, ip_address, geofence_valid, location_json, risk_score, fraud_flags_json, status, verified_at)
     VALUES (?, ?, ?, 'face', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      institutionId,
      profile?.id || null,
      clean(payload.verification_type) || "attendance",
      matchScore,
      confidence,
      liveness,
      quality,
      mfaRequired ? 1 : 0,
      clean(payload.device_id) || null,
      clean(payload.browser_fingerprint) || null,
      clean(payload.ip_address) || null,
      payload.geofence_valid !== false ? 1 : 0,
      payload.location ? JSON.stringify(payload.location) : null,
      verified ? 10 : 65,
      JSON.stringify(payload.fraud_flags || []),
      verified ? (mfaRequired && !payload.mfa_passed ? "mfa_pending" : "verified") : "failed",
      verified ? new Date() : null
    ]
  );

  if (profile && verified) {
    await query(
      `UPDATE biometric_profiles SET last_verification_at = NOW(), confidence_score = GREATEST(confidence_score, ?), updated_at = NOW() WHERE id = ?`,
      [confidence, profile.id]
    );
  }

  return {
    verification_id: ins.insertId,
    verified: verified && (!mfaRequired || payload.mfa_passed),
    mfa_required: mfaRequired,
    mfa_method: mfaRequired ? clean(payload.mfa_method) || "face_username" : null,
    match_score: matchScore,
    confidence_score: confidence,
    profile: profile
      ? {
          id: profile.id,
          full_name: profile.full_name,
          staff_number: profile.staff_number,
          tsc_number: profile.tsc_number,
          role: profile.role,
          department: profile.department,
          person_type: profile.person_type,
          twin_risk_flag: profile.twin_risk_flag
        }
      : null,
    message: verified
      ? mfaRequired && !payload.mfa_passed
        ? "Face matched — secondary verification required."
        : "Identity verified."
      : expectedProfileId && profile
        ? "Face does not match the verified username."
        : "Face verification failed."
  };
}

function formatClockTimeWithSeconds(date = new Date()) {
  return formatClockDisplayWithMs(date);
}

async function resolveStaffPhotoUrl(query, institutionId, profile, userId = 0) {
  if (profile?.metadata_json) {
    try {
      const meta = typeof profile.metadata_json === "string" ? JSON.parse(profile.metadata_json) : profile.metadata_json;
      if (meta?.photo_url || meta?.passport_photo_path) return meta.photo_url || meta.passport_photo_path;
    } catch (_) {
      /* ignore */
    }
  }
  const personType = String(profile?.person_type || "").toLowerCase();
  const personId = profile?.person_id;
  if (personType === "teacher" && personId) {
    const rows = await query(
      `SELECT passport_photo_path FROM teacher_profiles WHERE institution_id = ? AND id = ? LIMIT 1`,
      [institutionId, personId]
    ).catch(() => []);
    if (rows[0]?.passport_photo_path) return rows[0].passport_photo_path;
  }
  if ((personType === "support" || personType === "non_teaching") && personId) {
    const rows = await query(
      `SELECT passport_photo_path FROM non_teaching_staff_profiles WHERE institution_id = ? AND id = ? LIMIT 1`,
      [institutionId, personId]
    ).catch(() => []);
    if (rows[0]?.passport_photo_path) return rows[0].passport_photo_path;
  }
  if (userId) {
    const rows = await query(`SELECT passport_photo_path FROM users WHERE id = ? AND institution_id = ? LIMIT 1`, [userId, institutionId]).catch(() => []);
    if (rows[0]?.passport_photo_path) return rows[0].passport_photo_path;
  }
  return null;
}

async function mirrorBiometricClockToSwf(query, institutionId, profile, eventType, eventAt) {
  if (!institutionId || !profile) return null;
  const staffId = clean(profile.staff_number) || clean(profile.tsc_number) || clean(profile.person_id) || `STF-${Date.now()}`;
  const staffName = clean(profile.full_name) || "Staff";
  const staffCategory = /support/i.test(profile.role || "") ? "Support Staff" : clean(profile.role) || "Teacher";
  const date = eventAt.toISOString().slice(0, 10);
  const timeStr = formatEventTimeWithMs(eventAt);
  const normalizedType = String(eventType || "").includes("out") ? "clock_out" : "clock_in";
  await query(
    `INSERT INTO imis_swf_clock_events (
      institution_id, staff_id, staff_name, staff_category, event_type, event_at, event_date, event_time,
      method, biometric_status, created_by_user_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'face', 'verified', NULL)`,
    [institutionId, staffId, staffName, staffCategory, normalizedType, eventAt, date, timeStr]
  ).catch(() => null);
  const events = await query(
    `SELECT event_type, event_time FROM imis_swf_clock_events WHERE institution_id = ? AND staff_id = ? AND event_date = ? ORDER BY event_at ASC`,
    [institutionId, staffId, date]
  ).catch(() => []);
  const clockIn = events.find((e) => e.event_type === "clock_in");
  const clockOut = [...events].reverse().find((e) => e.event_type === "clock_out");
  const status = clockIn ? "Present" : "Absent";
  const existing = await query(
    `SELECT id FROM imis_swf_attendance_daily WHERE institution_id = ? AND staff_id = ? AND attendance_date = ? AND deleted_at IS NULL LIMIT 1`,
    [institutionId, staffId, date]
  ).catch(() => []);
  if (existing[0]) {
    await query(
      `UPDATE imis_swf_attendance_daily SET clock_in_time = ?, clock_out_time = ?, staff_name = ?, staff_category = ?, status = ?, method_primary = 'face', updated_at = NOW() WHERE id = ?`,
      [clockIn?.event_time || null, clockOut?.event_time || null, staffName, staffCategory, status, existing[0].id]
    ).catch(() => null);
    return existing[0].id;
  }
  const ins = await query(
    `INSERT INTO imis_swf_attendance_daily (institution_id, staff_id, staff_name, staff_category, attendance_date, clock_in_time, clock_out_time, status, method_primary, geofence_ok)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'face', 1)`,
    [institutionId, staffId, staffName, staffCategory, date, clockIn?.event_time || null, clockOut?.event_time || null, status]
  ).catch(() => null);
  return ins?.insertId || null;
}

async function lookupAttendanceUsername(query, institutionId, username, expectedCategory = "") {
  const ref = clean(username);
  if (!ref) throw new Error("Username is required.");
  const categoryFilter = clean(expectedCategory);

  const users = await query(
    `SELECT id, username, full_name, role, email FROM users
     WHERE institution_id = ? AND (LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)) LIMIT 1`,
    [institutionId, ref, ref]
  ).catch(() => []);

  let profile = null;
  let fullName = "";
  let category = categoryFilter || "Teacher";

  let matchedUser = null;
  if (users[0]) {
    matchedUser = users[0];
    fullName = clean(users[0].full_name) || clean(users[0].username);
    const role = String(users[0].role || "").toLowerCase();
    if (/teacher|tsc|principal|hoi|deputy/.test(role)) category = "Teacher";
    else if (/support|non.?teaching|staff|bursar|secretary/.test(role)) category = "Support Staff";
    const enroll = await resolveAccountFaceEnrollment(query, {
      institution_id: institutionId,
      identity: ref,
      payload: { id: users[0].id, username: users[0].username }
    });
    if (enroll.profile) profile = enroll.profile;
  }

  if (!profile) {
    const byRef = await query(
      `SELECT * FROM biometric_profiles
       WHERE institution_id = ? AND enrollment_status = 'enrolled' AND deleted_at IS NULL
         AND (staff_number = ? OR tsc_number = ? OR person_ref = ? OR LOWER(full_name) = LOWER(?))
       LIMIT 1`,
      [institutionId, ref, ref, ref, ref]
    ).catch(() => []);
    profile = byRef[0] || null;
    if (profile) fullName = profile.full_name;
  }

  if (!matchedUser && !profile) {
    return {
      ok: false,
      message: "Username not found for this institution. Confirm your login username or contact ICT to link your account."
    };
  }
  if (matchedUser && !profile) {
    return {
      ok: false,
      message:
        "Your account was found but facial biometrics are not enrolled yet. Open Staff Attendance → Biometric Centre (or ask ICT) to capture your face before clocking in."
    };
  }
  if (!profile) {
    return { ok: false, message: "Face biometrics not enrolled. Complete biometric enrollment before clocking in." };
  }

  if (categoryFilter && !new RegExp(categoryFilter.replace(/\s+/g, ".*"), "i").test(String(profile.role || category))) {
    if (categoryFilter === "Teacher" && !/teacher|tsc|principal/i.test(String(profile.role || ""))) {
      return { ok: false, message: `User is not registered under ${categoryFilter}.` };
    }
    if (categoryFilter === "Support Staff" && !/support|non|staff/i.test(String(profile.role || ""))) {
      return { ok: false, message: `User is not registered under ${categoryFilter}.` };
    }
  }

  return {
    ok: true,
    profile_id: profile.id,
    username: clean(users[0]?.username) || ref,
    full_name: fullName || profile.full_name,
    category: /support/i.test(profile.role || "") ? "Support Staff" : profile.role || category,
    staff_number: profile.staff_number || profile.tsc_number || ref,
    face_enrolled: profile.enrollment_status === "enrolled",
    photo_url: await resolveStaffPhotoUrl(query, institutionId, profile, users[0]?.id),
    message: "Username verified."
  };
}

function haversineM(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (x) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function validateGeofence(query, institutionId, lat, lng) {
  if (lat == null || lng == null || lat === "" || lng === "") return { valid: true, note: "No GPS" };
  const fences = await query(
    `SELECT * FROM attendance_geofences WHERE institution_id = ? AND active = 1`,
    [institutionId]
  ).catch(() => []);
  if (!fences.length) {
    await query(
      `INSERT IGNORE INTO attendance_geofences (institution_id, geofence_name, center_lat, center_lng, radius_m, active)
       VALUES (?, 'Main Campus', -1.286389, 36.817223, 500, 1)`,
      [institutionId]
    ).catch(() => null);
    const d = haversineM(Number(lat), Number(lng), -1.286389, 36.817223);
    return { valid: d <= 500, distance_m: Math.round(d), radius_m: 500 };
  }
  for (const f of fences) {
    const d = haversineM(Number(lat), Number(lng), Number(f.center_lat), Number(f.center_lng));
    if (d <= Number(f.radius_m || 500)) return { valid: true, distance_m: Math.round(d), geofence: f.geofence_name };
  }
  const f0 = fences[0];
  const d0 = haversineM(Number(lat), Number(lng), Number(f0.center_lat), Number(f0.center_lng));
  return { valid: false, distance_m: Math.round(d0), radius_m: Number(f0.radius_m || 500) };
}

async function clockBiometricAttendance(query, institutionId, payload = {}, user = null, ip = null) {
  const eventType = clean(payload.event_type || "clock_in").toLowerCase();
  const isOut = eventType.includes("out");
  const now = new Date();

  if (payload.demo && Number(payload.profile_id) === -1) {
    const demoProfile = {
      id: -1,
      full_name: payload.full_name || "Super System Developer (Demo)",
      staff_number: payload.staff_number || "SSD-001",
      tsc_number: "SSD-001",
      role: clean(payload.staff_category) || "Teacher",
      person_id: "SSD-001",
      department: "ICT"
    };
    await mirrorBiometricClockToSwf(query, institutionId, demoProfile, eventType, now);
    return {
      ok: true,
      demo: true,
      event: isOut ? "clock_out" : "clock_in",
      profile: demoProfile,
      verification_id: null,
      clock_time: formatClockTimeWithSeconds(now),
      message: "Verified successfully."
    };
  }

  const verification = await verifyFace(query, institutionId, {
    ...payload,
    verification_type: "attendance",
    expected_profile_id: payload.profile_id || payload.expected_profile_id
  });

  if (!verification.verified) {
    return { ok: false, ...verification };
  }

  const profile = verification.profile;
  const geo = await validateGeofence(query, institutionId, payload.gps_lat, payload.gps_lng);
  const staffCategory = clean(payload.staff_category) || (/support/i.test(profile.role || "") ? "Support Staff" : "Teacher");
  const staffId = clean(profile.staff_number) || clean(profile.tsc_number) || clean(profile.person_id) || clean(payload.staff_number);
  const dateStr = now.toISOString().slice(0, 10);
  const schedule = await getActiveClockSchedule(query, institutionId, staffCategory, dateStr);
  const lateOverride = await hasApprovedLateClockIn(query, institutionId, staffId, dateStr);
  const state = await getTodayClockState(query, institutionId, staffId, dateStr);
  const windowEval = evaluateClockWindow(schedule, now, isOut ? "clock_out" : "clock_in", {
    hasLateOverride: lateOverride,
    hasClockIn: state.has_clock_in,
    hasClockOut: state.has_clock_out
  });
  if (!windowEval.allowed) {
    return { ok: false, message: windowEval.reason, code: windowEval.late ? "LATE_REQUIRES_HOI" : "CLOCK_WINDOW_CLOSED" };
  }

  if (isOut) {
    const open = await query(
      `SELECT * FROM biometric_attendance WHERE institution_id = ? AND staff_id = ? AND clock_out_time IS NULL ORDER BY clock_in_time DESC LIMIT 1`,
      [institutionId, profile.person_id || profile.staff_number]
    );
    const row = open[0];
    if (!row) throw new Error("No open clock-in found for this staff member.");
    const hours = (now - new Date(row.clock_in_time)) / 3600000;
    await query(
      `UPDATE biometric_attendance SET clock_out_time = ?, hours_worked = ?, verification_score = ?, updated_at = NOW() WHERE id = ?`,
      [now, Math.round(hours * 100) / 100, verification.match_score, row.id]
    );
    await query(
      `UPDATE biometric_profiles SET last_attendance_verification_at = NOW() WHERE id = ?`,
      [profile.id]
    );
    await mirrorBiometricClockToSwf(query, institutionId, profile, eventType, now);
    return {
      ok: true,
      event: "clock_out",
      hours_worked: Math.round(hours * 100) / 100,
      profile,
      verification_id: verification.verification_id,
      geofence: geo,
      clock_time: formatClockTimeWithSeconds(now),
      message: "Verified successfully."
    };
  }

  const ins = await query(
    `INSERT INTO biometric_attendance
     (institution_id, staff_id, staff_number, tsc_number, national_id, full_name, role, department,
      verification_method, verification_score, clock_in_time, attendance_status, device_name, browser, ip_address, location, photo_snapshot, profile_id, verification_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'face', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      institutionId,
      profile.person_id,
      profile.staff_number,
      profile.tsc_number,
      profile.national_id,
      profile.full_name,
      profile.role,
      profile.department,
      verification.match_score,
      now,
      payload.attendance_status || "Present",
      clean(payload.device_name) || null,
      clean(payload.browser) || null,
      ip || null,
      geo.valid ? clean(payload.location) || "On campus" : `Outside geofence (${geo.distance_m}m)`,
      clean(payload.photo_snapshot) || null,
      profile.id,
      verification.verification_id
    ]
  );

  await query(`UPDATE biometric_profiles SET last_attendance_verification_at = NOW() WHERE id = ?`, [profile.id]);
  await bioAudit(query, institutionId, user, "BIO_ATTENDANCE_CLOCK_IN", "biometric_attendance", ins.insertId, profile.id, `${profile.full_name} clocked in`, payload, ip);
  await mirrorBiometricClockToSwf(query, institutionId, profile, eventType, now);

  return {
    ok: true,
    event: "clock_in",
    attendance_id: ins.insertId,
    profile,
    verification_id: verification.verification_id,
    geofence: geo,
    clock_time: formatClockTimeWithSeconds(now),
    message: "Verified successfully."
  };
}

async function getProfileSummary(query, institutionId, personType, personId) {
  const rows = await query(
    `SELECT * FROM biometric_profiles WHERE institution_id = ? AND person_type = ? AND person_id = ? AND deleted_at IS NULL LIMIT 1`,
    [institutionId, personType, personId]
  );
  const profile = rows[0];
  if (!profile) {
    return {
      face_enrolled: false,
      enrollment_status: "none",
      enrollment_date: null,
      quality_score: 0,
      confidence_score: 0,
      last_verification: null,
      last_attendance_verification: null
    };
  }
  const stepCount = await query(`SELECT COUNT(*) total FROM biometric_templates WHERE profile_id = ? AND template_type != 'composite'`, [profile.id]);
  let stepsCompleted = Number(stepCount[0]?.total || 0);
  if (profile.enrollment_status === "enrolled" && stepsCompleted < ENROLLMENT_STEPS.length) {
    stepsCompleted = ENROLLMENT_STEPS.length;
  }
  return {
    profile_id: profile.id,
    face_enrolled: profile.enrollment_status === "enrolled",
    enrollment_status: profile.enrollment_status,
    enrollment_date: profile.enrollment_date,
    quality_score: profile.quality_score,
    confidence_score: profile.confidence_score,
    twin_risk_flag: profile.twin_risk_flag,
    last_verification: profile.last_verification_at,
    last_attendance_verification: profile.last_attendance_verification_at,
    steps_completed: stepsCompleted,
    steps_total: ENROLLMENT_STEPS.length
  };
}

async function getVerificationHistory(query, institutionId, profileId, limit = 50) {
  return query(
    `SELECT id, verification_type, match_score, confidence_score, liveness_score, quality_score, status, mfa_required, verified_at, created_at
     FROM biometric_verifications WHERE institution_id = ? AND profile_id = ? ORDER BY created_at DESC LIMIT ?`,
    [institutionId, profileId, limit]
  );
}

async function getAttendanceDashboard(query, institutionId, date = todayIso()) {
  const rows = await query(
    `SELECT attendance_status, COUNT(*) total FROM biometric_attendance
     WHERE institution_id = ? AND DATE(clock_in_time) = ? GROUP BY attendance_status`,
    [institutionId, date]
  ).catch(() => []);
  const stats = { present: 0, absent: 0, late: 0, early_departures: 0, clocked_in: 0, clocked_out: 0, pending_verification: 0 };
  for (const r of rows) {
    const s = String(r.attendance_status || "").toLowerCase();
    const n = Number(r.total || 0);
    if (s.includes("present")) stats.present += n;
    else if (s.includes("late")) stats.late += n;
    else if (s.includes("absent")) stats.absent += n;
    else stats.present += n;
  }
  const inRows = await query(
    `SELECT COUNT(*) total FROM biometric_attendance WHERE institution_id = ? AND DATE(clock_in_time) = ?`,
    [institutionId, date]
  ).catch(() => [{ total: 0 }]);
  const outRows = await query(
    `SELECT COUNT(*) total FROM biometric_attendance WHERE institution_id = ? AND DATE(clock_in_time) = ? AND clock_out_time IS NOT NULL`,
    [institutionId, date]
  ).catch(() => [{ total: 0 }]);
  stats.clocked_in = Number(inRows[0]?.total || 0);
  stats.clocked_out = Number(outRows[0]?.total || 0);

  const enrolled = await query(
    `SELECT COUNT(*) total FROM biometric_profiles WHERE institution_id = ? AND enrollment_status = 'enrolled' AND deleted_at IS NULL`,
    [institutionId]
  ).catch(() => [{ total: 0 }]);
  const partial = await query(
    `SELECT COUNT(*) total FROM biometric_profiles WHERE institution_id = ? AND enrollment_status = 'partial' AND deleted_at IS NULL`,
    [institutionId]
  ).catch(() => [{ total: 0 }]);
  stats.pending_verification = Number(partial[0]?.total || 0);
  stats.enrolled = Number(enrolled[0]?.total || 0);

  const failRows = await query(
    `SELECT COUNT(*) total FROM biometric_verifications
     WHERE institution_id = ? AND DATE(created_at) = ? AND status = 'failed'`,
    [institutionId, date]
  ).catch(() => [{ total: 0 }]);
  stats.biometric_failures = Number(failRows[0]?.total || 0);

  const twinRows = await query(
    `SELECT COUNT(*) total FROM biometric_profiles
     WHERE institution_id = ? AND twin_risk_flag = 1 AND deleted_at IS NULL`,
    [institutionId]
  ).catch(() => [{ total: 0 }]);
  stats.twin_alerts = Number(twinRows[0]?.total || 0);

  const dupRows = await query(
    `SELECT COUNT(*) total FROM biometric_audit_logs
     WHERE institution_id = ? AND action_code LIKE '%DUPLICATE%' AND DATE(created_at) = ?`,
    [institutionId, date]
  ).catch(() => [{ total: 0 }]);
  stats.duplicate_attempts = Number(dupRows[0]?.total || 0);

  const gpsRows = await query(
    `SELECT COUNT(*) total FROM biometric_verifications
     WHERE institution_id = ? AND DATE(created_at) = ? AND geofence_valid = 0`,
    [institutionId, date]
  ).catch(() => [{ total: 0 }]);
  stats.gps_violations = Number(gpsRows[0]?.total || 0);

  const unknownDevRows = await query(
    `SELECT COUNT(*) total FROM attendance_devices
     WHERE institution_id = ? AND trusted = 0 AND last_seen_at >= DATE_SUB(NOW(), INTERVAL 1 DAY)`,
    [institutionId]
  ).catch(() => [{ total: 0 }]);
  stats.unknown_devices = Number(unknownDevRows[0]?.total || 0);

  stats.pending_enrollment = stats.pending_verification;
  stats.late_arrivals = stats.late;
  stats.absent_staff = stats.absent;

  const deptRows = await query(
    `SELECT department, COUNT(*) total FROM biometric_attendance WHERE institution_id = ? AND DATE(clock_in_time) = ? GROUP BY department`,
    [institutionId, date]
  ).catch(() => []);

  const trendRows = await query(
    `SELECT DATE(clock_in_time) d, COUNT(*) total FROM biometric_attendance
     WHERE institution_id = ? AND clock_in_time >= DATE_SUB(?, INTERVAL 30 DAY) GROUP BY DATE(clock_in_time) ORDER BY d ASC`,
    [institutionId, date]
  ).catch(() => []);

  return { date, stats, by_department: deptRows, trends: trendRows, demo: !stats.clocked_in && !stats.enrolled };
}

async function recalculateBiometrics(query, institutionId, profileId) {
  return completeEnrollment(query, institutionId, profileId);
}

async function registerDeviceTrust(query, institutionId, payload = {}) {
  const deviceId = clean(payload.device_id);
  if (!deviceId) return null;
  await query(
    `INSERT INTO attendance_devices (institution_id, device_id, device_name, browser, os_info, trusted, last_seen_at, fingerprint_hash, metadata_json)
     VALUES (?, ?, ?, ?, ?, ?, NOW(), ?, ?)
     ON DUPLICATE KEY UPDATE device_name=VALUES(device_name), browser=VALUES(browser), os_info=VALUES(os_info), last_seen_at=NOW(), metadata_json=VALUES(metadata_json)`,
    [
      institutionId,
      deviceId,
      clean(payload.device_name) || deviceId,
      clean(payload.browser) || null,
      clean(payload.os_info) || null,
      payload.trusted ? 1 : 0,
      clean(payload.fingerprint_hash) || null,
      payload.metadata ? JSON.stringify(payload.metadata) : null
    ]
  );
}

async function resolveAccountFaceEnrollment(query, account = {}) {
  const institutionId = Number(account?.institution_id || account?.payload?.institution_id || 0);
  if (!institutionId) return { enrolled: false, profile: null, profile_id: null };

  const username = clean(account?.identity || account?.payload?.username || "");
  const userId = Number(account?.payload?.id || 0);

  if (userId) {
    const byUser = await query(
      `SELECT * FROM biometric_profiles
       WHERE institution_id = ? AND person_type = 'user' AND person_id = ? AND enrollment_status = 'enrolled' AND deleted_at IS NULL
       LIMIT 1`,
      [institutionId, String(userId)]
    ).catch(() => []);
    if (byUser[0]) {
      return { enrolled: true, profile: byUser[0], profile_id: byUser[0].id };
    }
  }

  if (username) {
    const byRef = await query(
      `SELECT * FROM biometric_profiles
       WHERE institution_id = ? AND enrollment_status = 'enrolled' AND deleted_at IS NULL
         AND (staff_number = ? OR tsc_number = ? OR person_ref = ? OR national_id = ?)
       LIMIT 1`,
      [institutionId, username, username, username, username]
    ).catch(() => []);
    if (byRef[0]) {
      return { enrolled: true, profile: byRef[0], profile_id: byRef[0].id };
    }

    const teachers = await query(
      `SELECT id FROM teacher_profiles WHERE institution_id = ? AND (tsc_number = ? OR id_number = ?) LIMIT 1`,
      [institutionId, username, username]
    ).catch(() => []);
    if (teachers[0]) {
      const bio = await query(
        `SELECT * FROM biometric_profiles
         WHERE institution_id = ? AND person_type = 'teacher' AND person_id = ? AND enrollment_status = 'enrolled' AND deleted_at IS NULL
         LIMIT 1`,
        [institutionId, String(teachers[0].id)]
      ).catch(() => []);
      if (bio[0]) return { enrolled: true, profile: bio[0], profile_id: bio[0].id };
    }

    const support = await query(
      `SELECT id FROM non_teaching_staff_profiles WHERE institution_id = ? AND (staff_number = ? OR id_number = ?) LIMIT 1`,
      [institutionId, username, username]
    ).catch(() => []);
    if (support[0]) {
      const bio = await query(
        `SELECT * FROM biometric_profiles
         WHERE institution_id = ? AND person_type = 'support' AND person_id = ? AND enrollment_status = 'enrolled' AND deleted_at IS NULL
         LIMIT 1`,
        [institutionId, String(support[0].id)]
      ).catch(() => []);
      if (bio[0]) return { enrolled: true, profile: bio[0], profile_id: bio[0].id };
    }
  }

  return { enrolled: false, profile: null, profile_id: null };
}

function getRandomLivenessChallenge() {
  const idx = Math.floor(Math.random() * LIVENESS_CHALLENGES.length);
  return LIVENESS_CHALLENGES[idx];
}

function getEnrollmentStepsPublic() {
  return ENROLLMENT_STEPS.map((s, i) => ({
    ...s,
    index: i + 1,
    progress_label: `Capture ${i + 1} of ${ENROLLMENT_STEPS.length}`
  }));
}

module.exports = {
  ENROLLMENT_STEPS,
  LIVENESS_CHALLENGES,
  QUALITY_THRESHOLD,
  ensureBiometricTables,
  bioAudit,
  getOrCreateProfile,
  saveEnrollmentStep,
  clearEnrollmentStep,
  completeEnrollment,
  verifyFace,
  checkDuplicateFace,
  getRandomLivenessChallenge,
  getEnrollmentStepsPublic,
  clockBiometricAttendance,
  getProfileSummary,
  getVerificationHistory,
  getAttendanceDashboard,
  recalculateBiometrics,
  validateGeofence,
  registerDeviceTrust,
  resolveAccountFaceEnrollment,
  lookupAttendanceUsername,
  formatClockTimeWithSeconds,
  MATCH_THRESHOLD,
  MFA_THRESHOLD
};
