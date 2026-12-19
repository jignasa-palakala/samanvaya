# Venue layout persistence migration

Venue layouts are stored in PostgreSQL in `venue_layouts`, with a foreign key to
the PostgreSQL `events` table. Runtime layout reads and writes require the same
`DATABASE_URL` configuration as event persistence. The application creates the
layout table idempotently; no SQLite file is deleted or modified by this change.

To enable natural-language interpretation, configure `OPENAI_API_KEY` and
optionally `OPENAI_MODEL` in the backend environment. The default model is
`gpt-4.1-mini`. Without a key, or if the provider request fails, form selections
are sent directly to the deterministic geometry engine and the result is
identified as `algorithmic_fallback`. The browser never receives the key.

Before migrating an existing SQLite layout database, configure `DATABASE_URL`
and run from `backend`:

```powershell
.\venv\Scripts\python.exe -m scripts.migrate_venue_layouts `
  --sqlite-path .\data\auth.sqlite3 `
  --backup-path .\data\auth.sqlite3.pre-postgres-migration.bak
```

The command refuses to overwrite an existing backup, makes a SQLite backup
before connecting to PostgreSQL, validates UUIDs and event ownership by exact
event ID, and copies in one PostgreSQL transaction. It skips only records whose
PostgreSQL JSON payload already matches; differing destination records or
missing PostgreSQL events stop the migration. Keep the SQLite database and
backup until row counts and layouts have been verified.

Legacy payloads with `scale: "world-coordinates"` are recognized as physical
venue-unit coordinates. Unversioned payloads without that marker are copied
unchanged and labeled `legacy-unverified` for review in the designer; pixel
coordinates are never guessed or silently rescaled. The SQLite copy remains
available for reconciliation if event IDs differ or coordinate review is
needed. This repository does not contain production database credentials, so
the live PostgreSQL migration must be run and verified in the configured
deployment environment.