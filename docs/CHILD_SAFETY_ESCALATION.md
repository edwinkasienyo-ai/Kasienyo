# Child Safety Escalation Procedure

If content is confirmed or strongly suspected to be Child Sexual Abuse Material (CSAM):

1. DO NOT download, forward, or further view the content beyond what is necessary to make the report. Do not attempt independent verification beyond the minimum needed to file a report.
2. Immediately restrict access to the content (set `review_status = 'removed'`, but do NOT permanently delete the file yet — evidence preservation matters for the investigation).
3. Report to:
   - **DCI Anti-Human Trafficking & Child Protection Unit**  
     Directorate of Criminal Investigations, P.O. Box 30036-00100, Nairobi, Mazingira House, Kiambu Road
   - **National KE-CIRT/CC** (Kenya's Computer Incident Response Team)  
     Tel: +254-703-042700 / +254-730-172700  
     Email: incidents@ke-cirt.go.ke
   - If Cloudflare's CSAM Scanning Tool flagged it: Cloudflare will have already notified the configured admin email and, if NCMEC credentials are set up, filed a report automatically.
4. If a child appears to be in immediate danger: **National Child Helpline 116** (toll-free, 24hr) or WhatsApp **0722116116**.
5. Document: who reported it, when, the `content_reports.id`, actions taken, and who at DCI/KE-CIRT was contacted, in the `security_events` table with `event_type` appropriately extended if needed.
6. Preserve the file (do not delete) until law enforcement confirms it can be removed, but keep it in the restricted/removed state so it cannot be viewed or downloaded by anyone during that period.
