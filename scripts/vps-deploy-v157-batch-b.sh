#!/usr/bin/env bash
# IMIS v157 Batch B deploy — access, registry, SSD, attendance, misconduct
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
ARCHIVE="${IMIS_DEPLOY_ARCHIVE:-/tmp/imis-deploy-v157-batch-b.tgz}"

PASS=0
FAIL=0
WARN=0

report_item() {
  local id="$1"
  local status="$2"
  local found="$3"
  local corrected="$4"
  case "$status" in
    PASS) PASS=$((PASS + 1)); echo "[PASS] $id — $corrected" ;;
    FAIL) FAIL=$((FAIL + 1)); echo "[FAIL] $id — $found | Expected: $corrected" ;;
    WARN) WARN=$((WARN + 1)); echo "[WARN] $id — $found | Note: $corrected" ;;
    INFO) echo "[INFO] $id — $found" ;;
  esac
}

copy_into_app() {
  local rel="$1"
  if [ ! -f "$rel" ]; then
    echo "  SKIP $rel (missing on host)"
    return 1
  fi
  local dest="/app/$rel"
  docker exec "$CONTAINER" mkdir -p "$(dirname "$dest")"
  docker cp "$rel" "${CONTAINER}:${dest}"
  echo "  OK $rel"
  return 0
}

container_grep() {
  local pattern="$1"
  local file="$2"
  docker exec "$CONTAINER" grep -q "$pattern" "$file" 2>/dev/null
}

cd "$IMIS_ROOT"

echo ""
echo "================================================================"
echo " IMIS v157 BATCH B DEPLOY — ALL INSTITUTIONS"
echo "================================================================"
echo ""

if [ -f "$ARCHIVE" ]; then
  echo "[IMIS] Extracting $ARCHIVE ..."
  tar xzf "$ARCHIVE"
fi

DEPLOY_FILES=(
  "src/app.js"
  "src/services/biometricPlatformService.js"
  "src/services/institutionStaffIdentitySyncService.js"
  "routes/misconduct.js"
  "routes/learners-progression.js"
  "routes/security-users.js"
  "public/dashboard.js"
  "public/dashboard.html"
  "public/js/imis-sidebar-rev521.js"
  "public/js/imis-enterprise-modules-restore.js"
  "public/js/imis-admission-ext.js"
  "public/js/imis-users-profile-hub.js"
  "public/js/imis-exam-workflow-pipeline.js"
  "public/modules/misconduct/hub.js"
  "public/css/imis-attendance-register-rev158.css"
  "public/css/imis-compact-toolbar-rev159.css"
)

echo "[IMIS] Copying files into $CONTAINER ..."
for rel in "${DEPLOY_FILES[@]}"; do
  copy_into_app "$rel" || true
done

echo ""
echo "[IMIS] Restarting $CONTAINER ..."
docker restart "$CONTAINER"
sleep 20

echo ""
echo "================================================================"
echo " BATCH B VERIFICATION"
echo "================================================================"

# B1 Access Management hub
if container_grep 'enterprise-access-management' "/app/public/dashboard.js" && container_grep 'renderEnterprisePlaceholderHub("enterprise-access-management"' "/app/public/dashboard.js"; then
  report_item "B1_ACCESS_MGMT" "PASS" "blank white screen" "Access Management opens placeholder hub with submodule tabs"
else
  report_item "B1_ACCESS_MGMT" "FAIL" "no openModule handler" "enterprise-access-management -> renderEnterprisePlaceholderHub"
fi

# B2 Users Profile under Users Registration (hub removed; subs under enterprise-users-registration)
if container_grep 'reg-profile-teacher' "/app/public/js/imis-sidebar-rev521.js" && container_grep 'enterprise-users-registration' "/app/public/js/imis-sidebar-rev521.js"; then
  report_item "B2_PROFILE_MOVE" "PASS" "profile orphaned" "Bio data submodules under enterprise-users-registration"
else
  report_item "B2_PROFILE_MOVE" "FAIL" "profile subs missing in rev521" "reg-profile-* under enterprise-users-registration"
fi
if ! container_grep 'reg-profile-hub' "/app/public/js/imis-sidebar-rev521.js"; then
  report_item "B2_PROFILE_HUB_REMOVED" "PASS" "empty profile hub shown" "Users Profile & Bio Data Management hub removed"
else
  report_item "B2_PROFILE_HUB_REMOVED" "FAIL" "reg-profile-hub still in sidebar" "Remove empty Users Profile hub"
fi

# B3 SSD Institution Registry
if container_grep 'registryScope === "institutions"' "/app/public/dashboard.js"; then
  report_item "B3_SSD_REGISTRY" "PASS" "SSD cannot pick institutions" "institutions registry scope treated as enterprise for SSD"
else
  report_item "B3_SSD_REGISTRY" "FAIL" "institutions scope missing" "registryScope institutions in renderInstitutionsRegistry"
fi

# B4 HoI admin registration
if container_grep 'DEPUTY_HEAD_OF_INSTITUTION, ROLES.ICT_MANAGER' "/app/src/app.js"; then
  report_item "B4_HOI_ADMIN" "PASS" "only SSD could register deputy/ICT" "HoI/HOI2 may register Deputy + ICT; SSD registers all incl Principal"
else
  report_item "B4_HOI_ADMIN" "FAIL" "HoI admin roles not extended" "getInstitutionAdminAssignableRolesForActor in app.js"
fi

# B5 SSD unlimited exam access
if container_grep 'if (isSuperDeveloper()) return true;' "/app/public/js/imis-exam-workflow-pipeline.js"; then
  report_item "B5_SSD_EXAM" "PASS" "SSD blocked without institution" "SSD bypasses requireInstitutionScope and isInstitutionWorkflow"
else
  report_item "B5_SSD_EXAM" "FAIL" "SSD bypass missing" "isSuperDeveloper checks in exam workflow"
fi

# B6 Demo removal
if container_grep 'facial biometrics are not enrolled' "/app/src/services/biometricPlatformService.js"; then
  report_item "B6_BIO_DEMO" "PASS" "SSD demo clock-in" "Demo bypass removed; clearer biometric messages"
else
  report_item "B6_BIO_DEMO" "FAIL" "biometric messages missing" "biometricPlatformService.js clearer errors"
fi

# B7 Daily Mark Register
if container_grep 'att-learner-row' "/app/public/css/imis-attendance-register-rev158.css"; then
  report_item "B7_ATT_CSS" "PASS" "mark attendance overlaps name" "Grid layout CSS for learner rows"
else
  report_item "B7_ATT_CSS" "FAIL" "attendance CSS missing" "imis-attendance-register-rev158.css"
fi
if container_grep 'attendanceRegisterPeriod' "/app/public/dashboard.js"; then
  report_item "B7_REGISTER_PERIOD" "PASS" "no period selector" "Day/week/month/term/year register filters + toolbar"
else
  report_item "B7_REGISTER_PERIOD" "FAIL" "period selector missing" "attendanceRegisterPeriod in dashboard.js"
fi

# B8 Misconduct API
if container_grep 'mountMisconductRoutes' "/app/src/app.js"; then
  report_item "B8_MISCONDUCT_MOUNT" "PASS" "API endpoint not found" "misconduct routes mounted in app.js"
else
  report_item "B8_MISCONDUCT_MOUNT" "FAIL" "routes not mounted" "mountMisconductRoutes in app.js"
fi
if [ -f "$IMIS_ROOT/routes/misconduct.js" ]; then
  report_item "B8_MISCONDUCT_FILE" "PASS" "404 on /api/misconduct" "routes/misconduct.js deployed"
else
  report_item "B8_MISCONDUCT_FILE" "FAIL" "misconduct.js missing" "routes/misconduct.js on host"
fi

# B9 Misconduct submodules restored
if container_grep 'misconduct-database' "/app/public/js/imis-sidebar-rev521.js" && container_grep 'Misconduct & Indiscipline Entry' "/app/public/js/imis-sidebar-rev521.js"; then
  report_item "B9_MISCONDUCT_TABS" "PASS" "Database sub-module missing" "Entry + Database + Catalogue + Stats in sidebar"
else
  report_item "B9_MISCONDUCT_TABS" "FAIL" "misconduct subs incomplete" "misconduct-track full submodules in rev521"
fi

# B10 Compact toolbars + exit management
if container_grep 'imis-inline-icon-toolbar' "/app/public/css/imis-compact-toolbar-rev159.css" && container_grep 'Exit Management' "/app/public/js/imis-admission-ext.js"; then
  report_item "B10_UI_COMPACT" "PASS" "buttons hidden until scroll" "Inline icon toolbars + Exit Management panel"
else
  report_item "B10_UI_COMPACT" "FAIL" "compact UI missing" "imis-compact-toolbar-rev159.css + imis-admission-ext.js"
fi

# B11 Teacher registry sync
if container_grep 'syncAllProfilesFromUserRegistry' "/app/src/services/institutionStaffIdentitySyncService.js" && container_grep 'startRegistrySyncTimer' "/app/public/js/imis-users-profile-hub.js"; then
  report_item "B11_TEACHER_SYNC" "PASS" "teacher bio missing registry data" "Backend + 5s frontend biodata refresh from registry"
else
  report_item "B11_TEACHER_SYNC" "FAIL" "registry sync missing" "institutionStaffIdentitySyncService + imis-users-profile-hub timer"
fi

# B12 Attendance streams
if container_grep 'loadAttendanceStreamsForGrade' "/app/public/dashboard.js" && container_grep 'sortLearnersByFirstName' "/app/public/dashboard.js"; then
  report_item "B12_ATT_STREAMS" "PASS" "stream filter empty" "Institution streams dropdown + A-Z sort by first name"
else
  report_item "B12_ATT_STREAMS" "FAIL" "stream loading missing" "loadAttendanceStreamsForGrade in dashboard.js"
fi

echo ""
echo "================================================================"
echo " SUMMARY: PASS=$PASS FAIL=$FAIL WARN=$WARN"
echo "================================================================"
echo ""
if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
exit 0
