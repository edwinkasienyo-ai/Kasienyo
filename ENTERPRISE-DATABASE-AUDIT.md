# Enterprise Database Audit — rev132

## Indexes added (rev132)

- `curriculum_content(institution_id, grade, subject, status)`
- `curriculum_content(status, updated_at)`
- `online_admission_requests(status, institution_id)`
- `learners(institution_id, status)`
- `finance_fee_payments(institution_id, payment_date)`
- `attendance_records(institution_id, attendance_date)`

## Prior indexes (rev119/121)

- activity_logs, users, otp_verifications, sms_log, document_templates

## New table

```sql
curriculum_content — grade, subject, strand, sub_strand, term, file_path, version, status
```

## Backup

- `backupService` + `deploy/backup.sh` — see HOSTINGER-DEPLOYMENT-GUIDE.md

## Recommendations

- Partition `activity_logs` by month at 1M+ rows
- Add covering index on `academic_marks(institution_id, year, grade)` if analytics slow
