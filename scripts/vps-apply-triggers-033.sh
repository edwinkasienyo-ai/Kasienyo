#!/bin/bash
# Apply DELETE-protection triggers as MySQL root inside Docker (requires SUPER).
set -e
cd /var/www/imis
PW="$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD 2>/dev/null | tr -d '\r')"
if [ -z "$PW" ]; then
  echo "FAIL: cannot read MYSQL_ROOT_PASSWORD from imis_db container"
  exit 1
fi
MYSQL="docker exec imis_db mysql -uroot -p${PW} iims_school_system"

apply_trigger() {
  local name="$1"
  local table="$2"
  local body="$3"
  if ! $MYSQL -N -e "SELECT 1 FROM information_schema.tables WHERE table_schema='iims_school_system' AND table_name='${table}' LIMIT 1;" 2>/dev/null | grep -q 1; then
    echo "SKIP trigger ${name}: table ${table} missing"
    return 0
  fi
  $MYSQL -e "DROP TRIGGER IF EXISTS ${name};" 2>/dev/null || true
  $MYSQL -e "CREATE TRIGGER ${name} BEFORE DELETE ON ${table} FOR EACH ROW ${body};"
  echo "OK trigger ${name} on ${table}"
}

apply_trigger prevent_exam_marks_delete exam_marks_records \
  "SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Deletion of exam_marks_records is not permitted. Use soft-archive (is_archived) instead.'"

apply_trigger prevent_exam_marks_drafts_delete exam_marks_drafts \
  "SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Deletion of exam_marks_drafts is not permitted. Use soft-archive (is_archived) instead.'"

apply_trigger prevent_formative_delete formative_assessments \
  "SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Deletion of formative_assessments is not permitted.'"

echo "TRIGGERS_OK"
