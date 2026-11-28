# NV Sport

NV Sport is a badminton tournament operations app built with React, TypeScript, Vite, and Supabase. Supabase PostgreSQL is the source of truth for tournament, player, team, court, match, scoring, commentary, and platform settings data.

## Run locally

1. Install dependencies with `npm ci`.
2. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (the legacy anon key is also supported). Never expose a service-role key in browser configuration.
3. Start the app with `npm run dev`.

## Database

SQL migrations are in `supabase/migrations`. The latest migration adds transactional fixture creation, idempotent score/undo RPCs, persisted scoring settings, and Realtime publication membership. Review the target before deploying migrations:

```sh
supabase link --project-ref <project-ref>
supabase db push --dry-run --remote
supabase db push --remote
```

The remote push requires the Supabase CLI to be installed and authenticated. Only push to the intended project after reviewing the dry run and migration history.

## Checks

- `npm run build` — TypeScript and production bundle.
- `npm test -- --run` — unit and component tests.
- `npm run lint` — ESLint.
- `python3 supabase/tests/rls_validation_suite.py` — disposable PostgreSQL 16 RLS, grants, fixture-creation, scoring, idempotency, and undo validation. Requires Docker and a PostgreSQL image.

Passing local checks does not prove that hosted migrations were applied or that the live Auth roles, RLS policies, and Realtime delivery have been tested. See [the operations and verification guide](docs/NV_SPORT_USER_GUIDE_AND_E2E_TESTING.md).
