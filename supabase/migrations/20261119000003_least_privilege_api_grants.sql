-- NV Sport / SmashPoint - Least-privilege PostgREST table grants
-- Target: Supabase PostgreSQL 16
--
-- This migration restores the SQL privileges required for the existing RLS
-- policies to be usable through PostgREST. It does not create, drop, or alter
-- any RLS policy. Application roles continue to share the authenticated
-- database role; profiles.role checks in the existing policies authorize each
-- application role and tournament ownership.
--
-- Read grants are column-limited on tables containing contacts, internal
-- assignment identities, payment details, or audit data. Clients must request
-- explicit columns on those tables; SELECT * is intentionally not supported.

GRANT USAGE ON SCHEMA public TO anon, authenticated;

REVOKE ALL PRIVILEGES ON TABLE
  public.audit_logs,
  public.commentaries,
  public.courts,
  public.matches,
  public.match_games,
  public.match_participants,
  public.players,
  public.profiles,
  public.score_events,
  public.teams,
  public.team_players,
  public.tournaments,
  public.tournament_categories,
  public.tournament_registrations
FROM PUBLIC, anon, authenticated;

-- Remove column ACLs created by the Milestone 3.3 migration as well as table
-- ACLs: REVOKE ALL ON TABLE alone does not remove column-level grants.
REVOKE SELECT (id, email, full_name, avatar_url, role, phone, organization,
               created_at, updated_at)
  ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
REVOKE SELECT (id, full_name, avatar_url, gender, city, country,
               player_identifier, ranking, seed, status, club, created_at)
  ON TABLE public.players FROM PUBLIC, anon, authenticated;
REVOKE INSERT (id, full_name, avatar_url, gender, city, country,
                player_identifier, ranking, seed, status, club, email, phone,
                date_of_birth)
  ON TABLE public.players FROM PUBLIC, anon, authenticated;
REVOKE UPDATE (full_name, avatar_url, gender, city, country,
                player_identifier, ranking, seed, status, club, email, phone,
                date_of_birth)
  ON TABLE public.players FROM PUBLIC, anon, authenticated;

-- Profiles: the client auth service fetches these explicit columns for the
-- caller's own profile. profiles_select_policy limits rows to auth.uid() or a
-- Super Admin; anonymous users receive no base-table grant.
GRANT SELECT (id, email, full_name, avatar_url, role, phone, organization,
              created_at, updated_at)
  ON TABLE public.profiles TO authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.profiles TO authenticated;

-- Published tournament data. The existing SELECT policy filters rows; contact
-- details and the organizer's profile UUID are not available through the base
-- table to either API role.
GRANT SELECT (
  id, name, slug, description, sport, format, status, banner_url, logo_url,
  start_date, end_date, venue, city, country, organizer, total_courts,
  total_players, total_matches, created_at, updated_at, is_public
) ON TABLE public.tournaments TO anon, authenticated;
GRANT INSERT (
  name, slug, description, sport, format, status, banner_url, logo_url,
  start_date, end_date, venue, city, country, organizer, organizer_id,
  total_courts, total_players, total_matches, is_public
) ON TABLE public.tournaments TO authenticated;
GRANT UPDATE (
  name, slug, description, sport, format, status, banner_url, logo_url,
  start_date, end_date, venue, city, country, organizer, organizer_id,
  total_courts, total_players, total_matches, is_public
) ON TABLE public.tournaments TO authenticated;
GRANT DELETE ON TABLE public.tournaments TO authenticated;

-- Categories, teams, memberships and courts have no contact/PII columns. Their
-- SELECT policies expose only published-tournament rows to spectators; their
-- write policies allow only Super Admins and the owning Tournament Admin.
GRANT SELECT ON TABLE public.tournament_categories, public.teams,
  public.team_players, public.courts TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.tournament_categories,
  public.teams, public.team_players, public.courts TO authenticated;

-- Player base reads omit email, phone and date_of_birth. Public users use the
-- existing public_players projection; authenticated operator visibility is
-- row-limited by players_select_policy. Player PII is read through the
-- existing admin_player_contacts view, whose predicate limits rows to
-- tournament administrators and Super Admins.
GRANT SELECT (
  id, full_name, avatar_url, gender, city, country, player_identifier,
  ranking, seed, status, club, created_at, updated_at
) ON TABLE public.players TO authenticated;
GRANT INSERT (
  id, full_name, avatar_url, gender, city, country, player_identifier,
  ranking, seed, status, club
) ON TABLE public.players TO authenticated;
GRANT UPDATE (
  full_name, avatar_url, gender, city, country, player_identifier,
  ranking, seed, status, club
) ON TABLE public.players TO authenticated;
GRANT DELETE ON TABLE public.players TO authenticated;

-- Public registration reads omit payment state/reference, registered_by and
-- notes. Existing RLS restricts rows to published tournaments for spectators
-- and to the caller's authorized tournaments for operators.
GRANT SELECT (
  id, tournament_id, category_id, player_id, team_id, registration_type,
  status, seed, created_at, updated_at
) ON TABLE public.tournament_registrations TO anon, authenticated;
GRANT INSERT (
  tournament_id, category_id, player_id, team_id, registration_type, status,
  seed, entry_fee_paid, payment_reference, notes
) ON TABLE public.tournament_registrations TO authenticated;
GRANT UPDATE (
  category_id, player_id, team_id, registration_type, status, seed,
  entry_fee_paid, payment_reference, notes
) ON TABLE public.tournament_registrations TO authenticated;
GRANT DELETE ON TABLE public.tournament_registrations TO authenticated;

-- Match SELECT omits scorer_id/scorer_name. Existing RLS limits rows to
-- published tournaments or authorized operators. The existing
-- prevent_scorer_match_reassignment trigger restricts assigned scorers to
-- status/start_time/end_time/current_game/winner_side changes, while the
-- matches policies restrict their row access to assigned matches.
GRANT SELECT (
  id, tournament_id, category_id, category, match_type, round_name,
  match_number, court_id, scheduled_time, start_time, end_time, status,
  current_game, winner_side, created_at, updated_at
) ON TABLE public.matches TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.matches TO authenticated;

-- Bracket participants and games contain public competition state. Existing
-- policies restrict reads by tournament visibility and writes by operator
-- role; scorers may update games only for their assigned matches.
GRANT SELECT ON TABLE public.match_participants, public.match_games
  TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.match_participants,
  public.match_games TO authenticated;

-- Score events are append-only. No API role receives UPDATE or DELETE.
-- Public reads omit idempotency_key and created_by; INSERT attribution is
-- constrained by score_events_insert_policy.
GRANT SELECT (
  id, match_id, event_number, game_number, type, awarded_to, side_a_score,
  side_b_score, server_side, server_court, description, is_undoable,
  undone_event_id, created_at
) ON TABLE public.score_events TO anon, authenticated;
GRANT INSERT ON TABLE public.score_events TO authenticated;

-- Commentary is public for visible matches. Existing policies allow scorers to
-- insert only on assigned matches and reserve edits/deletes for organizers or
-- Super Admins. created_by is not exposed in reads.
GRANT SELECT (
  id, match_id, game_number, score_snapshot, text, type, created_at
) ON TABLE public.commentaries TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.commentaries TO authenticated;

-- Audit data is readable only by Super Admins through the existing RLS policy.
-- Writes remain trigger-only; audit_logs_insert_policy denies client inserts.
GRANT SELECT ON TABLE public.audit_logs TO authenticated;

-- Preserve the existing allowlisted view surfaces. These views own their
-- explicit projections and apply their existing row predicates.
GRANT SELECT ON TABLE public.public_profiles, public.public_players TO anon,
  authenticated;
GRANT SELECT ON TABLE public.admin_player_contacts TO authenticated;
