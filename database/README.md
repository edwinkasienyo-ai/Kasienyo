# Database

| File | Purpose |
|------|---------|
| `../sql/schema.sql` | Canonical MySQL schema |
| `schema.sql` | Symlink/copy target (use `npm run db:import`) |

Import:

```bash
npm run db:import
```

Configuration: `config/database/index.js`
