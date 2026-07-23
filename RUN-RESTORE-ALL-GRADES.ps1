# Restore grades 1-9 from academic_marks when batch only shows Grade 6.
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remote = "root@46.202.135.220"
$Base = "/var/www/imis"

Write-Host "Uploading restore scripts..."
scp "$Root\scripts\survey-batch-grades-joel.js" `
  "$Root\scripts\restore-batch-marks-from-academic-joel.js" `
  "$Root\scripts\vps-restore-all-grades.sh" `
  "$Root\scripts\import-grade6-endterm-joel.js" `
  "${Remote}:${Base}/scripts/"

Write-Host "Survey + restore all grades on VPS..."
$RestoreCmd = "cd ${Base}; sed -i 's/\r`$//' scripts/vps-restore-all-grades.sh; bash scripts/vps-restore-all-grades.sh apply"
ssh $Remote $RestoreCmd

Write-Host "Rebuild moderation snapshot..."
$ModCmd = @"
cd $Base; docker cp scripts/rebuild-batch-moderation-joel.js imis_app:/app/scripts/; docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 -e IMIS_SYSTEM_USER_ID=1 imis_app node scripts/rebuild-batch-moderation-joel.js --batch 26-27-02-MT-ALL-001
"@
ssh $Remote $ModCmd

Write-Host ""
Write-Host "Done. Deploy UI fixes: .\RUN-DEPLOY-673-EXAM-STATUS.ps1"
