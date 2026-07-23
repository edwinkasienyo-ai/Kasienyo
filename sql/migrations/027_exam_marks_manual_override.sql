-- Manual merit-list amendments must survive auto-sync / recompute.
-- Flags a marks record as a manual override so automated recompute skips it.
-- Re-runs are safe: a duplicate-column error is benign and ignored by the migration runner.
ALTER TABLE exam_marks_records ADD COLUMN manual_override TINYINT(1) NOT NULL DEFAULT 0 AFTER status;
