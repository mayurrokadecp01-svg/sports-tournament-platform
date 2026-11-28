# NV Sport Operations and Verification Guide

This guide records the current application behavior and separates local checks from hosted Supabase verification. A passing build or unit test is not proof of a committed production row or cross-browser Realtime delivery.

## Application scope

The badminton MVP uses Supabase as its business-data source of truth. The frontend represents persisted rows and refreshes relevant snapshots after writes and Realtime reconnects. It does not treat mock records as a fallback for failed database requests.

| Area | Database source and behavior |
|---|---|
| Authentication and roles | Supabase Auth plus `profiles`; protected routes are backed by database RLS. Signup creates spectator accounts. |
| Tournaments and categories | `tournaments`, `tournament_categories`; tournament statistics are read from the `tournament_statistics` view. Public lists respect visibility. |
| Players | `players` and the least-privilege `public_players` view. Sensitive contact fields are not included in public queries. |
| Teams | `teams`, `team_players`; edits and membership changes persist. |
| Courts | `courts`; availability and current-match relationships are database-backed. |
| Matches | `matches`, `match_participants`, `match_games`; `create_match_with_participants` creates fixtures atomically and assigns a database match number. |
| Scoring | `score_events`, `match_games`, `matches`; `record_match_point` and `undo_last_match_point` serialize and persist score changes. Point commands carry idempotency keys. |
| Commentary | `commentaries`; manual and enabled automatic entries persist after the score operation. |
| Platform settings | `platform_settings`; Super Admin writes use optimistic concurrency checks. Scoring rules cannot change while a match is live. |
| Access approval | `access_requests`; users can request `tournament_admin` or `scorer`, and Super Admin approval/rejection is transactional, audited, and synchronized. |
| Commentary attribution | The database writes the authenticated profile name and timestamp with each committed message. Public reads omit internal actor IDs. |
| Public live and results pages | Read persisted match, game, score-event, tournament, and commentary data. |
| Realtime | The latest migrations add the relevant public tables to `supabase_realtime`. Connected pages subscribe, refresh snapshots on reconnect, and do not use polling as a fallback. |

The supported competition workflow is badminton scoring (best of three games, configurable points, winning lead, cap, and deciding-game end change). Tournament format labels are metadata; automatic bracket generation and tournament registration/approval are not implemented workflows.

## Local setup

1. Install Node dependencies: `npm ci`.
2. Copy `.env.example` to `.env.local` and configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Browser code must never use a service-role key.
3. Ensure the Supabase project schema has all migrations under `supabase/migrations` applied.
4. Start the app with `npm run dev`.

The checked-in `supabase/config.toml` identifies this local CLI project. Before a remote migration push, confirm the linked project reference and inspect the dry run. The Supabase CLI deployment flow is documented in [Supabase's migration guide](https://supabase.com/docs/guides/deployment/database-migrations).

```sh
supabase link --project-ref <project-ref>
supabase db push --dry-run --remote
supabase db push --remote
```

The local Supabase CLI and a live database connection are required for those commands. Do not use the publishable key as a database password.

## Role checks to run against a non-production project

Use genuine accounts with these database roles. A route guard alone does not prove database authorization.

- **Super Admin:** create and edit a tournament, category, player, team, court, fixture, scorer assignment, and platform settings. Confirm each result after refresh.
- **Tournament Admin:** confirm access is limited to owned tournaments and that cross-tournament writes fail under RLS.
- **Assigned Scorer:** start an assigned match, score points, pause/resume, undo, and add commentary. Confirm the score event, game summary, match status, and commentary after a full page reload.
- **Unassigned Scorer:** try the same score RPC against a match assigned to another scorer; confirm the database rejects it.
- **Spectator and anonymous client:** read only public tournament/match data. Confirm private fixtures, profile PII, and platform settings are not exposed.
- **Multiple browsers:** make a committed change in one browser and verify it appears in the Admin Panel, dashboard, and applicable public page in another browser. Disconnect and reconnect a client and verify it reloads the newest database snapshot.
- **Concurrency:** submit the same score command twice with the same idempotency key; it should produce one point. Try concurrent points and stale settings writes; the database should serialize or reject stale operations without losing committed state.

Never test destructive operations against production fixtures. Use separate test tournament and player records and clean them up through authorized application operations.

## Automated validation

Run:

```sh
npm run build
npm test -- --run
npm run lint
python3 supabase/tests/rls_validation_suite.py
```

The PostgreSQL suite uses a uniquely named disposable container and applies the schema, RLS, hardening, grants, and database-operations migrations. It checks role permissions, RLS coverage, atomic fixture creation, scoring-rule protection during a live match, idempotent point insertion, match completion, and append-only undo. It requires Docker and the PostgreSQL 16 image.

## Verification state for this checkout

- Build, unit/component tests, and ESLint have passed locally.
- The browser bundle is split by route and has no oversized-chunk warning.
- Python validation scripts compile successfully.
- The linked Supabase project could not be reached from this environment (DNS lookup failed); the Supabase CLI is not installed, and Docker Desktop cannot be launched under the current managed environment. Therefore, hosted migration application, authenticated role checks, persistence across real sessions, RLS behavior on the hosted schema, and cross-browser Realtime delivery remain unverified here.

## Database migration overview

Migrations apply in timestamp order. The latest application migrations are [20261121000000_database_backed_operations.sql](../supabase/migrations/20261121000000_database_backed_operations.sql) and [20261122000000_access_requests_and_commentary_attribution.sql](../supabase/migrations/20261122000000_access_requests_and_commentary_attribution.sql). They add protected settings, transactional fixture/scoring/access-review RPCs, attributed commentary, the statistics view, and Realtime publication membership. Confirm remote migration history before deployment; never repair or rewrite migration history just to force a push.
