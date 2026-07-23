-- Class teacher assignments per grade/stream (institution scope)
CREATE TABLE IF NOT EXISTS class_teacher_assignments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  institution_id INT NOT NULL,
  grade VARCHAR(64) NOT NULL,
  stream VARCHAR(64) NOT NULL DEFAULT 'All',
  teacher_profile_id INT NULL,
  teacher_name VARCHAR(255) NOT NULL,
  user_id INT NULL,
  academic_year VARCHAR(32) NULL,
  assigned_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_class_teacher_grade_stream (institution_id, grade, stream),
  KEY idx_class_teacher_inst (institution_id),
  KEY idx_class_teacher_user (user_id)
);
