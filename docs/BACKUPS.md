# Database backups

Supabase's free plan has no automatic backups, so GitHub makes one every night.

- **When:** every day at 02:00 (Lagos time), and any time from GitHub → **Actions → Database backup → Run workflow**.
- **Where:** GitHub → Gafsky/clario → **Actions** → a "Database backup" run → **Artifacts** → `clario-backup-…`. Each copy is kept for 30 days. The repository is private, so only its owner can download them.
- **What's in it:** `roles.sql` and `schema.sql` (tables, functions and security rules) and `data.dump` (every business's records, sign-ins and the migration history).
- **Needs:** the GitHub secret `SUPABASE_DB_URL` (the database address with its password). If the database password is ever reset, update this secret or the backup stops working. GitHub emails the owner when a run fails.

## Restoring (needs a developer)

Into a new, empty Supabase project (never over the live one without care):

```sh
psql "$NEW_DB_URL" -f roles.sql
psql "$NEW_DB_URL" -f schema.sql
pg_restore --data-only --no-owner --disable-triggers -d "$NEW_DB_URL" data.dump
```

`--disable-triggers` is needed because the ledger tables refuse changes on purpose. Then point the app's
`EXPO_PUBLIC_SUPABASE_URL` and publishable key at the new project, and set up Google and Apple sign-in there.
