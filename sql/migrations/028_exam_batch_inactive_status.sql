-- Allow batches to be deactivated for Marks Entry / Moderation / Provisional Merit
-- while remaining visible in Final Merit List and assessment reports.
ALTER TABLE exam_batch_numbers
  MODIFY COLUMN status ENUM('active','inactive','archived') NOT NULL DEFAULT 'active';
