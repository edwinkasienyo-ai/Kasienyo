-- Marks-entry-only suspension (user may still use the rest of the portal).
ALTER TABLE users ADD COLUMN marks_entry_suspended TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN marks_entry_suspended_at DATETIME NULL;
ALTER TABLE users ADD COLUMN marks_entry_suspended_by_user_id BIGINT NULL;
