#!/bin/sh
curl -sk 'https://www.theimis.com/api/dashboard/institution/exam-status?institution_id=3' -o /tmp/exam-status.json
python3 << 'PY'
import json
with open("/tmp/exam-status.json") as f:
    d = json.load(f)
es = d.get("data", d).get("examStatus") or d.get("examStatus") or d
print("activeBatch:", es.get("activeBatch"))
print("marksEntryProgress:", es.get("marksEntryProgress"))
snaps = es.get("examStatusByBatch") or []
if snaps:
    s = snaps[0]
    print("primary snap:", s.get("batchNumber"), "nom:", s.get("nominalRegistered"), "marks:", s.get("marksSummary"))
print("previousBatch:", es.get("previousBatch"))
PY
