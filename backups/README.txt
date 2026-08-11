# Local database backups (too large for GitHub)

Store SQL dumps here on your PC and on the VPS. They are **not** pushed to GitHub.

## Recommended

- Keep the latest 2–3 hourly dumps only (delete older to save SSD space).
- VPS path: `/var/www/imis/backups/` or MySQL dump cron.
- Copy newest dump to external drive if SSD is failing.

## Restore (example)

```bash
mysql -u imis_app -p iims_school_system < imis-db-YYYY-MM-DD.sql
```

See `../system-recovery/README.md` for full recovery steps.
