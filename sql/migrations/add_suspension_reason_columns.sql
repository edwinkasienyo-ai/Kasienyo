-- Fix: Unknown column 'suspension_reason' after login
-- Prefer: restart app (npm start) — columns are added automatically on boot.
-- Or run these statements once in MySQL Workbench / CLI:

ALTER TABLE users ADD COLUMN suspended_reason TEXT NULL;
ALTER TABLE users ADD COLUMN suspension_reason VARCHAR(255) NULL;

UPDATE users
SET suspension_reason = NULLIF(TRIM(CAST(suspended_reason AS CHAR)), '')
WHERE suspension_reason IS NULL
  AND suspended_reason IS NOT NULL;

ALTER TABLE institutions ADD COLUMN suspension_reason VARCHAR(255) NULL;
