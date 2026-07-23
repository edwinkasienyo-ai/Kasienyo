-- IMIS performance indexes — safe to re-run (duplicate index errors are ignored by apply script)
-- Run: node scripts/apply-performance-indexes.js

ALTER TABLE activity_logs ADD INDEX idx_activity_inst_created (institution_id, created_at);
ALTER TABLE activity_logs ADD INDEX idx_activity_inst_action_id (institution_id, action, id);
ALTER TABLE activity_logs ADD INDEX idx_activity_inst_id (institution_id, id);

ALTER TABLE learners ADD INDEX idx_institution (institution_id);
ALTER TABLE learners ADD INDEX idx_learners_inst_grade_stream (institution_id, grade, stream);
ALTER TABLE learners ADD INDEX idx_learners_inst_status (institution_id, status);

ALTER TABLE teacher_profiles ADD INDEX idx_teacher_inst_status (institution_id, status);

ALTER TABLE attendance_records ADD INDEX idx_attendance_inst_date (institution_id, attendance_date);
ALTER TABLE attendance_records ADD INDEX idx_att_class_date (institution_id, grade, stream, attendance_date);

ALTER TABLE exam_marks_records ADD INDEX idx_exam_marks_inst_batch (institution_id, batch_id);
ALTER TABLE exam_marks_records ADD INDEX idx_exam_marks_learner_batch (learner_id, batch_id);
ALTER TABLE exam_marks_records ADD INDEX idx_exam_marks_la_batch (institution_id, batch_id, learning_area);

ALTER TABLE exam_entry_authorizations ADD INDEX idx_exam_ea_inst_batch (institution_id, batch_id);
ALTER TABLE exam_entry_authorizations ADD INDEX idx_exam_ea_user_batch (user_id, batch_id);

ALTER TABLE exam_candidate_registrations ADD INDEX idx_exam_nom_batch_inst (batch_id, institution_id);
ALTER TABLE exam_candidate_registrations ADD INDEX idx_exam_nom_learner_batch (learner_id, batch_id);

ALTER TABLE exam_batch_numbers ADD INDEX idx_exam_batch_inst_status (institution_id, status);

ALTER TABLE users ADD INDEX idx_users_inst_role (institution_id, role);
ALTER TABLE finance_fee_payments ADD INDEX idx_fee_payments_inst_date (institution_id, payment_date);
