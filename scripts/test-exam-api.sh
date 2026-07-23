#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
source .env 2>/dev/null || true
TOKEN=$(node -e "
require('dotenv').config();
const jwt=require('jsonwebtoken');
const s=process.env.JWT_SECRET||'';
const t=jwt.sign({id:2,role:'HEAD_OF_INSTITUTION_2',institution_id:3,full_name:'Test'},s,{expiresIn:'1h'});
process.stdout.write(t);
")
HDR=(-H "Authorization: Bearer $TOKEN" -H "X-Forwarded-Proto: https")
BASE="http://127.0.0.1:5002/api/exam-engine/workflow"

echo "=== batches ==="
curl -sL -m 30 "${HDR[@]}" "$BASE/batches?institution_id=3" | head -c 800
echo ""

BID=$(curl -sL -m 30 "${HDR[@]}" "$BASE/batches?institution_id=3" | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{try{const j=JSON.parse(d);const b=(j.items||j.batches||[])[0];console.log(b?.id||0);}catch(e){console.log(0);}});")
echo "batch_id=$BID"

if [ "$BID" != "0" ] && [ -n "$BID" ]; then
  echo "=== marks/entry ==="
  curl -sL -m 30 "${HDR[@]}" "$BASE/marks/entry?institution_id=3&batch_id=$BID" | head -c 500
  echo ""
  echo "=== moderation ==="
  curl -sL -m 30 "${HDR[@]}" "$BASE/moderation?institution_id=3&batch_id=$BID&skip_auto_process=1" | head -c 500
  echo ""
fi

echo "=== merit-report ==="
curl -sL -m 60 -w "\nhttp:%{http_code} time:%{time_total}\n" "${HDR[@]}" "$BASE/merit-report/institution-wide?institution_id=3&batch_number=26-27-02-MT-ALL-001&exam_type=End%20Term&term=Term%201&academic_year=2026/2027" | tail -c 600
