const { query } = require("../config/db");
const { getTableColumns } = require("../utils/tableColumns");

let auditLogsEnsured = null;
let examWorkflowTablesEnsured = null;
let examEnterpriseDepthTablesEnsured = null;

async function ensureAuditLogsTable() {
  if (auditLogsEnsured) return auditLogsEnsured;
  auditLogsEnsured = (async () => {
    await query(`
CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NULL,
  actor_user_id VARCHAR(100) NULL,
  actor_role VARCHAR(60) NULL,
  action VARCHAR(120) NOT NULL,
  entity_name VARCHAR(120) NULL,
  entity_id VARCHAR(80) NULL,
  details_json JSON NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_institution (institution_id, created_at),
  INDEX idx_audit_actor (actor_user_id, created_at),
  INDEX idx_audit_action (action, created_at)
)`).catch(() => {});

    const [{ total: activityTotal } = { total: 0 }] = await query(
      "SELECT COUNT(*) AS total FROM activity_logs"
    ).catch(() => [{ total: 0 }]);
    const [{ total: auditTotal } = { total: 0 }] = await query(
      "SELECT COUNT(*) AS total FROM audit_logs"
    ).catch(() => [{ total: 0 }]);
    if (Number(activityTotal) > 0 && Number(auditTotal) === 0) {
      await query(
        `INSERT INTO audit_logs
          (institution_id, actor_user_id, actor_role, action, entity_name, entity_id, details_json, created_at)
         SELECT institution_id, actor_user_id, actor_role, action, entity_name, entity_id, details_json, created_at
         FROM activity_logs
         ORDER BY id ASC`
      ).catch(() => {});
    }
  })();
  return auditLogsEnsured;
}

async function ensureColumn(tableName, columnName, definition) {
  const cols = await getTableColumns(tableName);
  if (!cols.has(columnName)) {
    await query(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${definition}`).catch(() => {});
  }
}

async function ensureExamWorkflowTables() {
  if (examWorkflowTablesEnsured) return examWorkflowTablesEnsured;
  examWorkflowTablesEnsured = (async () => {
    await query(`
CREATE TABLE IF NOT EXISTS exam_results_batches (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  title VARCHAR(255) NOT NULL,
  grade VARCHAR(60) NULL,
  stream VARCHAR(80) NULL,
  subject VARCHAR(150) NULL,
  exam_type VARCHAR(80) NULL,
  term VARCHAR(40) NULL,
  year INT NULL,
  workflow_status VARCHAR(40) NOT NULL DEFAULT 'entered',
  marks_count INT NOT NULL DEFAULT 0,
  mean_percentage DECIMAL(6,2) NULL,
  integrity_passed TINYINT(1) NOT NULL DEFAULT 0,
  summary_json JSON NULL,
  validated_at DATETIME NULL,
  moderated_at DATETIME NULL,
  verified_at DATETIME NULL,
  processed_at DATETIME NULL,
  released_at DATETIME NULL,
  validated_by_user_id VARCHAR(100) NULL,
  moderated_by_user_id VARCHAR(100) NULL,
  verified_by_user_id VARCHAR(100) NULL,
  processed_by_user_id VARCHAR(100) NULL,
  released_by_user_id VARCHAR(100) NULL,
  created_by_user_id VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_results_batches_inst_status (institution_id, workflow_status),
  INDEX idx_results_batches_inst_filters (institution_id, grade, subject, year, term),
  CONSTRAINT fk_results_batches_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`).catch(() => {});

    await query(`
CREATE TABLE IF NOT EXISTS exam_results_batch_marks (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  batch_id BIGINT NOT NULL,
  mark_id BIGINT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_batch_mark (batch_id, mark_id),
  INDEX idx_batch_marks_inst (institution_id, batch_id),
  CONSTRAINT fk_batch_marks_batch FOREIGN KEY (batch_id) REFERENCES exam_results_batches(id) ON DELETE CASCADE,
  CONSTRAINT fk_batch_marks_mark FOREIGN KEY (mark_id) REFERENCES academic_marks(id) ON DELETE CASCADE,
  CONSTRAINT fk_batch_marks_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`).catch(() => {});

    await query(`
CREATE TABLE IF NOT EXISTS exam_results_batch_events (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  batch_id BIGINT NOT NULL,
  from_status VARCHAR(40) NULL,
  to_status VARCHAR(40) NULL,
  action VARCHAR(60) NOT NULL,
  actor_user_id VARCHAR(100) NULL,
  actor_role VARCHAR(60) NULL,
  remarks TEXT NULL,
  details_json JSON NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_batch_events_inst_batch (institution_id, batch_id, created_at),
  CONSTRAINT fk_batch_events_batch FOREIGN KEY (batch_id) REFERENCES exam_results_batches(id) ON DELETE CASCADE,
  CONSTRAINT fk_batch_events_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`).catch(() => {});

    await ensureColumn("academic_marks", "workflow_status", "VARCHAR(40) NULL DEFAULT 'entered'");
    await ensureColumn("academic_marks", "workflow_locked", "TINYINT(1) NOT NULL DEFAULT 0");
    await ensureColumn("academic_marks", "results_batch_id", "BIGINT NULL");

    await query(`
CREATE TABLE IF NOT EXISTS promotion_decisions (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  learner_id BIGINT NOT NULL,
  grade VARCHAR(60) NULL,
  academic_year INT NULL,
  term VARCHAR(40) NULL,
  decision VARCHAR(40) NOT NULL DEFAULT 'promoted',
  remarks TEXT NULL,
  teacher_recommendation TEXT NULL,
  hod_recommendation TEXT NULL,
  principal_approval VARCHAR(40) NULL,
  performance_summary_json JSON NULL,
  workflow_status VARCHAR(40) NOT NULL DEFAULT 'recorded',
  decided_by_user_id VARCHAR(100) NULL,
  decided_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_promotion_inst_learner (institution_id, learner_id),
  INDEX idx_promotion_inst_year (institution_id, academic_year, term),
  CONSTRAINT fk_promotion_institution FOREIGN KEY (institution_id) REFERENCES institutions(id),
  CONSTRAINT fk_promotion_learner FOREIGN KEY (learner_id) REFERENCES learners(id)
)`).catch(() => {});

    await query(`
CREATE TABLE IF NOT EXISTS graduation_decisions (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  learner_id BIGINT NOT NULL,
  grade VARCHAR(60) NULL,
  academic_year INT NULL,
  term VARCHAR(40) NULL,
  eligible TINYINT(1) NOT NULL DEFAULT 1,
  decision VARCHAR(40) NOT NULL DEFAULT 'graduated',
  remarks TEXT NULL,
  competencies_summary_json JSON NULL,
  workflow_status VARCHAR(40) NOT NULL DEFAULT 'recorded',
  decided_by_user_id VARCHAR(100) NULL,
  decided_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_graduation_inst_learner (institution_id, learner_id),
  INDEX idx_graduation_inst_year (institution_id, academic_year, term),
  CONSTRAINT fk_graduation_institution FOREIGN KEY (institution_id) REFERENCES institutions(id),
  CONSTRAINT fk_graduation_learner FOREIGN KEY (learner_id) REFERENCES learners(id)
)`).catch(() => {});
  })();
  return examWorkflowTablesEnsured;
}

async function ensureExamEnterpriseDepthTables() {
  if (examEnterpriseDepthTablesEnsured) return examEnterpriseDepthTablesEnsured;
  examEnterpriseDepthTablesEnsured = (async () => {
    await query(`
CREATE TABLE IF NOT EXISTS exam_question_moderation_events (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  question_id BIGINT NOT NULL,
  from_status VARCHAR(40) NULL,
  to_status VARCHAR(40) NOT NULL,
  action VARCHAR(40) NOT NULL,
  actor_user_id VARCHAR(100) NULL,
  remarks TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_qmod_inst_question (institution_id, question_id, created_at),
  CONSTRAINT fk_qmod_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`).catch(() => {});

    await query(`
CREATE TABLE IF NOT EXISTS competency_evidence_uploads (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  learner_id BIGINT NOT NULL,
  competency_id VARCHAR(120) NOT NULL,
  file_path VARCHAR(512) NOT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'pending',
  uploaded_by VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_comp_evidence_inst (institution_id, learner_id),
  CONSTRAINT fk_comp_evidence_institution FOREIGN KEY (institution_id) REFERENCES institutions(id),
  CONSTRAINT fk_comp_evidence_learner FOREIGN KEY (learner_id) REFERENCES learners(id)
)`).catch(() => {});

    await query(`
CREATE TABLE IF NOT EXISTS exam_report_print_jobs (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  job_type VARCHAR(80) NOT NULL DEFAULT 'report',
  status VARCHAR(40) NOT NULL DEFAULT 'queued',
  payload_json JSON NULL,
  created_by VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_print_jobs_inst_status (institution_id, status),
  CONSTRAINT fk_print_jobs_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`).catch(() => {});

    await ensureColumn("exam_question_bank", "moderation_status", "VARCHAR(40) NULL");
  })();
  return examEnterpriseDepthTablesEnsured;
}

module.exports = {
  ensureAuditLogsTable,
  ensureExamWorkflowTables,
  ensureExamEnterpriseDepthTables,
  ensureColumn
};
