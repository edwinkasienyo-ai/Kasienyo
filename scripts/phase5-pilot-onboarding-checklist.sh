#!/usr/bin/env bash
# Phase 5 — Pilot onboarding wave checklist (5–10 schools).
set -euo pipefail
echo "Phase 5 pilot onboarding checklist:"
echo "  [ ] Phase 0 stable 7 days (zero unplanned PM2 restarts)"
echo "  [ ] Phase 1 audit gaps remediated (admission tables, high-severity queries)"
echo "  [ ] Phase 3 Artillery load test passed (p95 < 2s, error rate < 1%)"
echo "  [ ] Uptime Kuma monitors: /api/health, MySQL, Redis"
echo "  [ ] Per-school institution_id verified in .env and DB"
echo "  [ ] HOI peer isolation tested for dual-HOI schools"
echo "  [ ] Backup restore drill completed on DB VPS (Phase 2)"
echo ""
echo "Wave 1 target: 5–10 schools. Do not exceed until Phase 3 gate passes."
