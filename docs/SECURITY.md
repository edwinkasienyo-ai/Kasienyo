# THE-IMIS Security & Data Retention

## Active learner records

Learner records remain active while the learner is enrolled. After withdrawal or graduation, institution admins may archive records via the Archives module; archived records follow the recycle-bin policy below.

## Recycle bin (soft-deleted records)

Soft-deleted items are retained for **30 days** before automatic purge. This window allows recovery from accidental deletion.

## Login attempts & security audit

- `login_attempts`: retained **180 days** (configurable via `AUDIT_RETENTION_DAYS`).
- `activity_logs` / `security_audit_immutable`: retained **180 days** unless a longer period is required for an open incident.

## Backups

Production backups should use `BACKUP_ENCRYPTION_ENABLED=true` with a `BACKUP_ENCRYPTION_KEY` of at least 32 characters. Plaintext backups must not be stored off-site.

## Data subject requests

Statutory response windows are configured via `DPA_RESPONSE_WINDOW_DAYS` in `.env`. **Do not set this until legal counsel confirms the correct number** — until then, new requests show `due_by_pending: true`.

## Hosting location

Production VPS: Hostinger, documented at `46.202.135.220`. Cross-border transfer review required under Kenya DPA 2019 before replicating backups outside Kenya.

## ODPC registration

Organizational registration with the Office of the Data Protection Commissioner is pending. Upload the certificate via Security & Audit → Compliance once received.
