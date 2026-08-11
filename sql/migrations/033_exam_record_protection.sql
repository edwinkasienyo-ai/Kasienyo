-- Permanent exam record protection (Layer 1 + Layer 3)
-- Run after backup. Blocks hard DELETE on exam marks and formative records.

ALTER TABLE exam_marks_records
  ADD COLUMN IF NOT EXISTS is_archived TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS archived_reason TEXT NULL,
  ADD COLUMN IF NOT EXISTS archived_by BIGINT NULL,
  ADD COLUMN IF NOT EXISTS archived_at DATETIME NULL;

ALTER TABLE exam_marks_drafts
  ADD COLUMN IF NOT EXISTS is_archived TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS archived_reason TEXT NULL,
  ADD COLUMN IF NOT EXISTS archived_by BIGINT NULL,
  ADD COLUMN IF NOT EXISTS archived_at DATETIME NULL;

ALTER TABLE formative_assessments
  ADD COLUMN IF NOT EXISTS is_archived TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS archived_reason TEXT NULL,
  ADD COLUMN IF NOT EXISTS archived_by BIGINT NULL,
  ADD COLUMN IF NOT EXISTS archived_at DATETIME NULL;

DROP TRIGGER IF EXISTS prevent_exam_marks_delete;
DROP TRIGGER IF EXISTS prevent_formative_delete;
DROP TRIGGER IF EXISTS prevent_exam_marks_drafts_delete;

DELIMITER $$

CREATE TRIGGER prevent_exam_marks_delete
BEFORE DELETE ON exam_marks_records
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000'
  SET MESSAGE_TEXT = 'Deletion of exam_marks_records is not permitted. Use soft-archive (is_archived) instead.';
END$$

CREATE TRIGGER prevent_exam_marks_drafts_delete
BEFORE DELETE ON exam_marks_drafts
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000'
  SET MESSAGE_TEXT = 'Deletion of exam_marks_drafts is not permitted. Use soft-archive (is_archived) instead.';
END$$

CREATE TRIGGER prevent_formative_delete
BEFORE DELETE ON formative_assessments
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000'
  SET MESSAGE_TEXT = 'Deletion of formative_assessments is not permitted.';
END$$

DELIMITER ;

-- Layer 2: revoke DELETE from application user (ignore errors if user missing)
-- REVOKE DELETE ON iims_school_system.exam_marks_records FROM 'imis_app'@'%';
-- REVOKE DELETE ON iims_school_system.exam_marks_drafts FROM 'imis_app'@'%';
-- REVOKE DELETE ON iims_school_system.formative_assessments FROM 'imis_app'@'%';
