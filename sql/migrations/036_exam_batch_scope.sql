-- Exam batch scope: grade + learning area + structure per batch (Assessment & Academic)
CREATE TABLE IF NOT EXISTS exam_batch_scope (
  id INT AUTO_INCREMENT PRIMARY KEY,
  batch_id BIGINT UNSIGNED NOT NULL,
  grade VARCHAR(20) NOT NULL,
  learning_area VARCHAR(100) NOT NULL,
  structure VARCHAR(50),
  FOREIGN KEY (batch_id) REFERENCES exam_batch_numbers(id)
);

CREATE INDEX idx_exam_batch_scope_batch ON exam_batch_scope (batch_id);
CREATE INDEX idx_exam_batch_scope_batch_grade ON exam_batch_scope (batch_id, grade);
