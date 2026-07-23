# Deploy merit list ↔ exam entry sync (609-merit-exam-entry)
$key = Join-Path $env:USERPROFILE ".ssh\id_ed25519_imis"
$root = Split-Path $PSScriptRoot -Parent
$vpsHost = "root@46.202.135.220"
$remote = "/var/www/imis"

$files = @(
  @{ Local = Join-Path $root "public\js\imis-exam-workflow-pipeline.js"; Remote = "$remote/public/js/" },
  @{ Local = Join-Path $root "public\js\imis-merit-list-report.js"; Remote = "$remote/public/js/" },
  @{ Local = Join-Path $root "public\js\imis-exam-engine-registry.js"; Remote = "$remote/public/js/" },
  @{ Local = Join-Path $root "public\js\imis-exam-domain-primary.js"; Remote = "$remote/public/js/" },
  @{ Local = Join-Path $root "public\js\imis-exam-results.js"; Remote = "$remote/public/js/" },
  @{ Local = Join-Path $root "public\js\imis-exam-nav.js"; Remote = "$remote/public/js/" },
  @{ Local = Join-Path $root "public\js\imis-exam-workspace-hub.js"; Remote = "$remote/public/js/" },
  @{ Local = Join-Path $root "public\js\imis-exam-engine.js"; Remote = "$remote/public/js/" },
  @{ Local = Join-Path $root "public\dashboard.html"; Remote = "$remote/public/" },
  @{ Local = Join-Path $root "public\sw.js"; Remote = "$remote/public/" },
  @{ Local = Join-Path $root "deploy\health-check-cron.sh"; Remote = "$remote/deploy/" },
  @{ Local = Join-Path $root "public\dashboard.js"; Remote = "$remote/public/" },
  @{ Local = Join-Path $root "public\js\dashboard-data.js"; Remote = "$remote/public/js/" },
  @{ Local = Join-Path $root "public\js\dashboard-institution.js"; Remote = "$remote/public/js/" },
  @{ Local = Join-Path $root "public\js\dashboard-v2-shared.js"; Remote = "$remote/public/js/" },
  @{ Local = Join-Path $root "public\js\dashboard-teacher.js"; Remote = "$remote/public/js/" },
  @{ Local = Join-Path $root "public\css\imis-merit-list-report.css"; Remote = "$remote/public/css/" },
  @{ Local = Join-Path $root "public\css\imis-dashboard-intel-rev270.css"; Remote = "$remote/public/css/" },
  @{ Local = Join-Path $root "public\css\imis-exam-workflow-gold-rev340.css"; Remote = "$remote/public/css/" },
  @{ Local = Join-Path $root "public\css\imis-exam-workflow-rev323.css"; Remote = "$remote/public/css/" },
  @{ Local = Join-Path $root "src\services\examWorkflowPipelineService.js"; Remote = "$remote/src/services/" },
  @{ Local = Join-Path $root "src\services\institutionMeritReportService.js"; Remote = "$remote/src/services/" },
  @{ Local = Join-Path $root "scripts\prewarm-merit-cache.js"; Remote = "$remote/scripts/" },
  @{ Local = Join-Path $root "scripts\install-vps-crons.sh"; Remote = "$remote/scripts/" },
  @{ Local = Join-Path $root "scripts\tune-mysql-vps.sh"; Remote = "$remote/scripts/" },
  @{ Local = Join-Path $root "src\services\meritReportHtmlRenderer.js"; Remote = "$remote/src/services/" },
  @{ Local = Join-Path $root "src\services\joelOminoLearningAreaGroups.js"; Remote = "$remote/src/services/" },
  @{ Local = Join-Path $root "src\app.js"; Remote = "$remote/src/" },
  @{ Local = Join-Path $root "src\utils\examRouteRoleGuard.js"; Remote = "$remote/src/utils/" },
  @{ Local = Join-Path $root "ecosystem.config.js"; Remote = "$remote/" },
  @{ Local = Join-Path $root "routes\exam-workflow-pipeline.js"; Remote = "$remote/routes/" },
  @{ Local = Join-Path $root "routes\admission-ext.js"; Remote = "$remote/routes/" }
)

foreach ($f in $files) {
  Write-Host "Uploading $($f.Local) ..."
  & scp -i $key $f.Local "${vpsHost}:$($f.Remote)"
  if ($LASTEXITCODE -ne 0) { exit 1 }
}

Write-Host "Restarting PM2 ..."
& ssh -i $key $vpsHost "dos2unix $remote/scripts/install-vps-crons.sh $remote/scripts/tune-mysql-vps.sh 2>/dev/null || true && bash $remote/scripts/install-vps-crons.sh && bash $remote/scripts/tune-mysql-vps.sh 2>/dev/null || true && chmod +x $remote/deploy/health-check-cron.sh && echo 0 > /var/run/imis_health_fail_streak 2>/dev/null || true && cd $remote && node scripts/prewarm-merit-cache.js && pm2 reload imis --update-env && pm2 save && sleep 25 && curl -s -m 15 -H 'X-Forwarded-Proto: https' -o /dev/null -w 'health:%{http_code}\n' http://127.0.0.1:5002/api/health"
exit $LASTEXITCODE
