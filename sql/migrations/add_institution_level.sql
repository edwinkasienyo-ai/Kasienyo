-- Institution CBC level code (P, PJ, JS, SS) for portal scoping and dashboard filters.
ALTER TABLE institutions
  ADD COLUMN institution_level VARCHAR(32) NULL DEFAULT NULL;

-- Optional backfill when institution_type is populated (run after column exists):
-- UPDATE institutions SET institution_level = 'PJ' WHERE (institution_level IS NULL OR TRIM(institution_level) = '') AND UPPER(COALESCE(institution_type, '')) LIKE '%PRIMARY%JUNIOR%';
-- UPDATE institutions SET institution_level = 'JS' WHERE (institution_level IS NULL OR TRIM(institution_level) = '') AND UPPER(COALESCE(institution_type, '')) LIKE '%JUNIOR%SECONDARY%';
-- UPDATE institutions SET institution_level = 'SS' WHERE (institution_level IS NULL OR TRIM(institution_level) = '') AND UPPER(COALESCE(institution_type, '')) LIKE '%SENIOR%SECONDARY%';
-- UPDATE institutions SET institution_level = 'P'  WHERE (institution_level IS NULL OR TRIM(institution_level) = '') AND UPPER(COALESCE(institution_type, '')) LIKE '%PRIMARY%';
