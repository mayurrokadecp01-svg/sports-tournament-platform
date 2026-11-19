-- ==============================================================================
-- NV Sport / SmashPoint Platform - PostgreSQL Database Migration (Milestone 3.2 Final)
-- Production Relational Schema for Tournament Management & Live Scoring
-- Target: Supabase PostgreSQL 16
--
-- REVISION HISTORY
-- Rev 1: bootstrap_initial_super_admin — concurrency-safe (advisory lock + re-check)
--        and narrowly bypasses prevent_role_self_elevation via transaction-scoped flag.
-- Rev 2: prevent_role_self_elevation — bootstrap bypass requires BOTH auth.uid() IS NULL
--        (no JWT identity, i.e. service_role) AND the transaction-scoped flag being set.
--        Ordinary authenticated users can never satisfy auth.uid() IS NULL.
-- Rev 3: protect_active_team_player_membership — extended to cover UPDATE in addition to
--        DELETE. Validates OLD membership to prevent invalidating existing active fixtures.
-- Rev 4: validate_match_participant_integrity — extended to validate that the doubles
--        team's category type matches the match category (from tournament_categories).
-- Rev 5: public_profiles / public_players views — rebuilt with security_invoker = true so
--        the view executes with the calling role's permissions, making Milestone 3.3 RLS
--        policies on the base tables the authoritative access gate.
--        GRANT SELECT on the views to anon and authenticated.
-- Rev 6: fk_courts_current_match upgraded to composite FK (tournament_id, current_match_id)
--        → matches(tournament_id, id) preventing cross-tournament court/match assignment.
-- Rev 7: validate_registration_integrity trigger added to tournament_registrations —
--        validates team-tournament scope, team category vs category type, and
--        singles category type for singles registrations.
-- Rev 8: prevent_role_self_elevation bootstrap bypass hardened: GUC flag alone is
--        insufficient; bypass also requires current_user to match the bootstrap
--        function's catalog owner, making it code-path-bound rather than data-bound.
-- Rev 9: Concurrency strategy corrected:
--        - Spurious FOR KEY SHARE on match rows removed from membership trigger.
--        - bool_or+FOR UPDATE (invalid in PG) replaced with two separate
--          SELECT...FOR UPDATE queries (one per named player) in validate_match_participant_integrity.
--        - FOR UPDATE on team_players rows is the sole shared serialization primitive.
-- Rev 10: enforce_doubles_team_size trigger on team_players enforces exactly-2 MVP rule;
--         uses FOR UPDATE on the team row to serialize concurrent inserts.
-- Rev 11: validate_match_category_consistency trigger on matches enforces agreement
--         among category_id, denormalized category column, and match_type.
--         Defines safe open-draw (NULL category_id) behaviour explicitly.
-- Rev 12: Gender and age eligibility explicitly documented as deferred to Milestone 4.
-- Rev 13: Integrity corrections (batch):
--   Issue 1 — validate_registration_integrity: doubles registration requires
--              exactly 2 team members.
--   Issue 2 — protect_category_type_change trigger: prevents UPDATE OF category on
--              tournament_categories when active registrations or matches exist.
--              protect_team_category_change trigger: prevents UPDATE OF category on
--              teams when active registrations or match_participants exist.
--   Issue 3 — validate_match_participant_integrity: open-draw (category_id IS NULL)
--              doubles participants must have a recognised doubles category type;
--              FOR UPDATE locks acquired in ascending player_id order.
-- Rev 14: Concurrency and registration corrections:
--   Issue 1 — Parent-team locking protocol: enforce_doubles_team_size and
--              protect_active_team_player_membership lock parent team(s) FOR UPDATE
--              before membership count / active-fixture decisions. When moving between
--              teams (OLD.team_id <> NEW.team_id), locks are acquired in deterministic
--              team UUID order (LEAST, GREATEST) to prevent deadlocks.
--   Issue 2 — Registration lifecycle: validate_registration_integrity enforces complete
--              doubles team (exactly 2 members) only for active statuses ('pending',
--              'approved', 'waitlist'). Allows transitioning incomplete teams to
--              'rejected' or 'withdrawn' without violation while preserving scoping checks.
--   Issue 3 — Category mutation concurrency: validate_registration_integrity,
--              validate_match_category_consistency, and validate_match_participant_integrity
--              acquire FOR SHARE locks on tournament_categories, serializing with
--              protect_category_type_change. validate_match_participant_integrity acquires
--              FOR SHARE on teams, serializing with protect_team_category_change.
--              Lock acquisition order (team_players FOR UPDATE -> teams FOR SHARE)
--              matches engine-level lock order to prevent deadlocks.
-- Rev 15: Match integrity protection and concurrency hardening:
--   Objective 1 — validate_match_category_consistency: on UPDATE, prevents incompatible
--                 changes to category_id, category, or match_type when participant
--                 records already exist. match_type mutation is rejected if any participants
--                 exist; category mutation is rejected if assigned teams do not match
--                 the new category type. Scheduling, scoring, and court updates are unaffected.
--   Objective 2 — validate_match_participant_integrity acquires FOR SHARE on the parent
--                 matches row, serializing participant assignment with concurrent match
--                 category/type updates without introducing deadlocks.
-- ==============================================================================

-- Enable cryptographic extensions for secure hashing and random generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==============================================================================
-- 1. UTILITY FUNCTIONS & BASE TRIGGERS
-- ==============================================================================

-- Function: Automatically maintain updated_at timestamps with safe search_path
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- Function: Auto-create public profile upon user signup in auth.users
-- Safe for users with or without email (phone auth, social auth, or anonymous)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_email     VARCHAR(255);
  v_full_name VARCHAR(255);
BEGIN
  v_email := NEW.email;

  -- Safe fallback sequence: metadata full_name -> name -> display_name -> email prefix -> phone -> User ID
  v_full_name := COALESCE(
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'name',
    NEW.raw_user_meta_data->>'display_name',
    CASE
      WHEN NEW.email IS NOT NULL AND position('@' in NEW.email) > 1
        THEN split_part(NEW.email, '@', 1)
      WHEN NEW.phone IS NOT NULL
        THEN NEW.phone
      ELSE 'User ' || substr(NEW.id::text, 1, 8)
    END
  );

  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (NEW.id, v_email, v_full_name, 'spectator')
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ==============================================================================
-- 2. TABLE DEFINITIONS
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 2.1 profiles
-- Links to Supabase Auth. Stores application roles and contact details.
-- Email is nullable to support phone-only authentication.
-- ------------------------------------------------------------------------------
CREATE TABLE public.profiles (
  id           UUID         PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email        VARCHAR(255) UNIQUE,
  full_name    VARCHAR(255) NOT NULL,
  avatar_url   TEXT,
  role         VARCHAR(50)  NOT NULL DEFAULT 'spectator'
                 CHECK (role IN ('super_admin', 'tournament_admin', 'scorer', 'spectator')),
  phone        VARCHAR(50),
  organization VARCHAR(255),
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ------------------------------------------------------------------------------
-- Function: prevent_role_self_elevation
-- Blocks any attempt to change a profile's role unless the calling actor is an
-- established super_admin.
--
-- BOOTSTRAP BYPASS (Rev 2 / Rev 8 — hardened):
-- The only exception is bootstrap_initial_super_admin(), which runs as SECURITY DEFINER
-- under the function owner's database role. The bypass requires ALL THREE conditions:
--   (a) auth.uid() IS NULL — no JWT identity; always satisfied by service_role calls and
--       never satisfied by an authenticated client request.
--   (b) The transaction-scoped GUC 'nvsport.bootstrap_in_progress' = 'true' — set only
--       inside bootstrap_initial_super_admin(), which is itself service_role-restricted.
--   (c) current_user matches the catalog owner of bootstrap_initial_super_admin — binds
--       the bypass to the actual SECURITY DEFINER execution context, not to any GUC value
--       that any session might set. A regular API caller (anon / authenticated) runs as
--       the PostgREST database role, which never matches the bootstrap function owner.
-- All three conditions must hold simultaneously. No client-originated call can satisfy (a).
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_role_self_elevation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_bootstrap_owner TEXT;
BEGIN
  IF (OLD.role IS DISTINCT FROM NEW.role) THEN

    -- Hardened bootstrap bypass (all three conditions required):
    -- (a) No JWT identity — service_role / postgres direct connection only
    -- (b) Transaction-scoped bootstrap flag set by bootstrap_initial_super_admin()
    -- (c) current_user is the catalog owner of bootstrap_initial_super_admin —
    --     binds the bypass to SECURITY DEFINER execution context, not GUC state alone
    IF auth.uid() IS NULL
       AND current_setting('nvsport.bootstrap_in_progress', true) = 'true'
    THEN
      SELECT r.rolname INTO v_bootstrap_owner
      FROM pg_catalog.pg_proc p
      JOIN pg_catalog.pg_roles r ON r.oid = p.proowner
      WHERE p.proname = 'bootstrap_initial_super_admin'
        AND p.pronamespace = 'public'::regnamespace
      LIMIT 1;

      IF current_user = v_bootstrap_owner THEN
        RETURN NEW;
      END IF;
    END IF;

    -- For every other caller: actor must be an established super_admin
    IF NOT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'super_admin'
    ) THEN
      RAISE EXCEPTION 'Unauthorized: Role modification is restricted to Super Administrators.';
    END IF;

  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_profiles_role
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_role_self_elevation();

-- ------------------------------------------------------------------------------
-- Function: bootstrap_initial_super_admin (C1 — concurrency-safe)
-- Establishes the very first super_admin.
-- Self-locking: fails immediately if any super_admin already exists.
-- Concurrency-safe: acquires a transaction-level advisory lock before the
--   existence check to prevent two simultaneous calls from both passing.
-- Access: service_role only (enforced by REVOKE / GRANT below).
-- Bypass: sets transaction-scoped GUC so prevent_role_self_elevation allows
--   the UPDATE; the flag is cleared immediately after and expires at commit/rollback.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.bootstrap_initial_super_admin(target_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- Acquire an exclusive transaction-level advisory lock to serialize concurrent
  -- bootstrap attempts. hashtext() produces a stable INT4 from the string key.
  -- The lock is released automatically when the transaction ends.
  PERFORM pg_advisory_xact_lock(hashtext('nvsport_bootstrap_super_admin')::BIGINT);

  -- Re-check inside the lock (double-checked locking; prevents TOCTOU race)
  IF EXISTS (SELECT 1 FROM public.profiles WHERE role = 'super_admin') THEN
    RAISE EXCEPTION 'Bootstrap locked: A Super Administrator is already established.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = target_user_id) THEN
    RAISE EXCEPTION 'Bootstrap failed: Target user profile % does not exist.', target_user_id;
  END IF;

  -- Activate the transaction-scoped bypass flag for prevent_role_self_elevation.
  -- is_local = true: the setting reverts automatically on commit or rollback.
  PERFORM set_config('nvsport.bootstrap_in_progress', 'true', true);

  UPDATE public.profiles
  SET role = 'super_admin'
  WHERE id = target_user_id;

  -- Clear the bypass flag immediately (defense-in-depth; the transaction scope already
  -- guarantees it cannot outlive this transaction).
  PERFORM set_config('nvsport.bootstrap_in_progress', '', true);
END;
$$;

-- Revoke public execution; grant strictly to service_role only
REVOKE EXECUTE ON FUNCTION public.bootstrap_initial_super_admin(UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.bootstrap_initial_super_admin(UUID) FROM anon;
REVOKE EXECUTE ON FUNCTION public.bootstrap_initial_super_admin(UUID) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.bootstrap_initial_super_admin(UUID) TO service_role;

-- ------------------------------------------------------------------------------
-- 2.2 tournaments
-- Master tournament entities across athletic disciplines.
-- ------------------------------------------------------------------------------
CREATE TABLE public.tournaments (
  id             UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  name           VARCHAR(255) NOT NULL,
  slug           VARCHAR(255) NOT NULL UNIQUE,
  description    TEXT,
  sport          VARCHAR(50)  NOT NULL DEFAULT 'badminton',
  format         VARCHAR(50)  NOT NULL DEFAULT 'single_elimination'
                   CHECK (format IN ('single_elimination', 'double_elimination', 'round_robin', 'group_stage_knockout')),
  status         VARCHAR(50)  NOT NULL DEFAULT 'upcoming'
                   CHECK (status IN ('upcoming', 'ongoing', 'completed', 'cancelled')),
  banner_url     TEXT,
  logo_url       TEXT,
  start_date     DATE         NOT NULL,
  end_date       DATE         NOT NULL,
  venue          VARCHAR(255) NOT NULL,
  city           VARCHAR(100) NOT NULL,
  country        VARCHAR(100) NOT NULL DEFAULT 'India',
  organizer      VARCHAR(255) NOT NULL,
  organizer_id   UUID         REFERENCES public.profiles(id) ON DELETE SET NULL,
  contact_email  VARCHAR(255),
  contact_phone  VARCHAR(50),
  total_courts   INTEGER      NOT NULL DEFAULT 1  CHECK (total_courts > 0),
  total_players  INTEGER      NOT NULL DEFAULT 0  CHECK (total_players >= 0),
  total_matches  INTEGER      NOT NULL DEFAULT 0  CHECK (total_matches >= 0),
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_tournament_dates CHECK (end_date >= start_date)
);

CREATE TRIGGER set_tournaments_updated_at
  BEFORE UPDATE ON public.tournaments
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ------------------------------------------------------------------------------
-- 2.3 tournament_categories
-- Specific divisions/sub-brackets within a tournament.
-- Composite UNIQUE (tournament_id, id) enables composite foreign key scoping
-- so matches and registrations can enforce category-tournament consistency.
-- ------------------------------------------------------------------------------
CREATE TABLE public.tournament_categories (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id    UUID        NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  name             VARCHAR(100) NOT NULL,
  category         VARCHAR(50)  NOT NULL
                     CHECK (category IN (
                       'mens_singles', 'womens_singles', 'mens_doubles', 'womens_doubles',
                       'mixed_doubles', 'boys_singles_u19', 'girls_singles_u19', 'open'
                     )),
  max_participants INTEGER      NOT NULL DEFAULT 32 CHECK (max_participants > 0),
  entry_fee        NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (entry_fee >= 0),
  prize_pool       VARCHAR(100),
  status           VARCHAR(50)  NOT NULL DEFAULT 'open'
                     CHECK (status IN ('open', 'closed', 'in_progress', 'completed')),
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  -- Composite unique: enables composite FK (tournament_id, id) in matches and registrations
  CONSTRAINT uq_tournament_category_id UNIQUE (tournament_id, id)
);

CREATE TRIGGER set_tournament_categories_updated_at
  BEFORE UPDATE ON public.tournament_categories
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ------------------------------------------------------------------------------
-- Function: protect_category_type_change (Issue 2 / Rev 14)
-- Prevents changing tournament_categories.category when the category is already
-- referenced in:
--   • tournament_registrations (non-rejected/withdrawn)
--   • matches (any match, since changing the category type would break
--     the category/match_type compatibility enforced by validate_match_category_consistency)
-- Allows correction when no dependent records exist.
--
-- CONCURRENCY STRATEGY (Rev 14):
-- During UPDATE of category, PostgreSQL acquires an exclusive row lock (FOR NO KEY UPDATE)
-- on the tournament_categories row. Dependent transactions (registration creation/update
-- in validate_registration_integrity, match creation/update in validate_match_category_consistency,
-- and participant assignment in validate_match_participant_integrity) acquire a FOR SHARE lock
-- on the corresponding tournament_categories row.
--
-- Because FOR SHARE conflicts with FOR NO KEY UPDATE:
--   1. If category UPDATE starts first: concurrent registrations/matches block on the
--      tournament_categories FOR SHARE lock until the UPDATE commits. Once committed,
--      they read the updated category type and validate against the new value.
--   2. If registration/match tx starts first: it holds FOR SHARE. The category UPDATE
--      blocks until the registration/match tx commits. Once committed, the UPDATE
--      trigger executes, finds the newly created dependent record in the EXISTS query,
--      and aborts with an exception.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_category_type_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.category IS DISTINCT FROM NEW.category THEN
    -- Block if any active registration references this category
    IF EXISTS (
      SELECT 1 FROM public.tournament_registrations
      WHERE category_id = OLD.id
        AND tournament_id = OLD.tournament_id
        AND status NOT IN ('rejected', 'withdrawn')
    ) THEN
      RAISE EXCEPTION
        'Category Type Change Rejected: Category % (%) has active registrations. '
        'All registrations must be rejected or withdrawn before changing the category type.',
        OLD.id, OLD.category;
    END IF;

    -- Block if any match references this category
    IF EXISTS (
      SELECT 1 FROM public.matches
      WHERE category_id = OLD.id
        AND tournament_id = OLD.tournament_id
    ) THEN
      RAISE EXCEPTION
        'Category Type Change Rejected: Category % (%) has scheduled or completed matches. '
        'Remove all match references to this category before changing its type.',
        OLD.id, OLD.category;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_category_type_change
  BEFORE UPDATE OF category ON public.tournament_categories
  FOR EACH ROW EXECUTE FUNCTION public.protect_category_type_change();

-- ------------------------------------------------------------------------------
-- 2.4 players
-- Athlete registry with official identifiers (e.g., BWF ID).
-- PII columns: date_of_birth, email, phone — excluded from public views.
-- ------------------------------------------------------------------------------
CREATE TABLE public.players (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name         VARCHAR(255) NOT NULL,
  avatar_url        TEXT,
  gender            VARCHAR(20)  NOT NULL CHECK (gender IN ('male', 'female', 'other')),
  date_of_birth     DATE,                   -- Protected PII — excluded from public_players view
  email             VARCHAR(255),           -- Protected PII — excluded from public_players view
  phone             VARCHAR(50),            -- Protected PII — excluded from public_players view
  city              VARCHAR(100) NOT NULL,
  country           VARCHAR(100) NOT NULL DEFAULT 'India',
  player_identifier VARCHAR(100) NOT NULL UNIQUE,
  ranking           INTEGER      CHECK (ranking > 0),
  seed              INTEGER      CHECK (seed > 0),
  status            VARCHAR(50)  NOT NULL DEFAULT 'active'
                      CHECK (status IN ('active', 'injured', 'suspended', 'inactive')),
  club              VARCHAR(255),
  created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TRIGGER set_players_updated_at
  BEFORE UPDATE ON public.players
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ------------------------------------------------------------------------------
-- 2.5 teams
-- Doubles pairs or team rosters.
-- category matches the tournament_categories.category enum so that
-- validate_match_participant_integrity can cross-check team vs match category.
-- Composite UNIQUE (tournament_id, id) enables participant scoping.
-- ------------------------------------------------------------------------------
CREATE TABLE public.teams (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name          VARCHAR(255) NOT NULL,
  tournament_id UUID         NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  category      VARCHAR(50)  NOT NULL
                  CHECK (category IN (
                    'mens_singles', 'womens_singles', 'mens_doubles', 'womens_doubles',
                    'mixed_doubles', 'boys_singles_u19', 'girls_singles_u19', 'open'
                  )),
  seed          INTEGER      CHECK (seed > 0),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  -- Composite unique: enables composite FK (tournament_id, id) in match_participants
  CONSTRAINT uq_tournament_team_id UNIQUE (tournament_id, id)
);

CREATE TRIGGER set_teams_updated_at
  BEFORE UPDATE ON public.teams
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ------------------------------------------------------------------------------
-- Function: protect_team_category_change (Issue 2 / Rev 14)
-- Prevents changing teams.category when the team is already referenced in:
--   • tournament_registrations (any non-rejected, non-withdrawn registration)
--   • match_participants (any participant row — these survive match completion)
-- Allows safe category correction when no such references exist.
--
-- CONCURRENCY STRATEGY (Rev 14):
-- During UPDATE of teams.category, PostgreSQL acquires an exclusive row lock on the
-- teams row. Dependent operations acquire compatible serialization locks on this row:
--   • validate_registration_integrity() acquires FOR UPDATE on teams.
--   • validate_match_participant_integrity() acquires FOR SHARE on teams.
--
-- Both lock modes conflict with the UPDATE lock on teams:
--   1. If team category UPDATE starts first: registration and participant transactions
--      block on the teams row lock until the UPDATE commits. When unblocked, they
--      evaluate against the newly committed team category.
--   2. If registration/participant tx starts first: it holds FOR UPDATE / FOR SHARE on
--      the team. The category UPDATE blocks until the dependent transaction commits.
--      When unblocked, protect_team_category_change checks EXISTS for active
--      registrations or match_participants, finds the newly created record, and aborts.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_team_category_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.category IS DISTINCT FROM NEW.category THEN
    -- Block if any active registration references this team
    IF EXISTS (
      SELECT 1 FROM public.tournament_registrations
      WHERE team_id = OLD.id
        AND status NOT IN ('rejected', 'withdrawn')
    ) THEN
      RAISE EXCEPTION
        'Category Change Rejected: Team % has active registrations. '
        'Withdraw all registrations before changing the team category.',
        OLD.id;
    END IF;

    -- Block if any match participant references this team
    IF EXISTS (
      SELECT 1 FROM public.match_participants
      WHERE team_id = OLD.id
    ) THEN
      RAISE EXCEPTION
        'Category Change Rejected: Team % is referenced in match participant records. '
        'Remove the team from all match fixtures before changing its category.',
        OLD.id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_team_category_change
  BEFORE UPDATE OF category ON public.teams
  FOR EACH ROW EXECUTE FUNCTION public.protect_team_category_change();

-- ------------------------------------------------------------------------------
-- 2.6 team_players
-- Junction mapping individual athletes into doubles partnerships.
-- MVP rule: each doubles team has EXACTLY two members (no substitutes).
-- This is enforced by enforce_doubles_team_size() trigger below.
-- ------------------------------------------------------------------------------
CREATE TABLE public.team_players (
  id        UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id   UUID        NOT NULL REFERENCES public.teams(id)   ON DELETE CASCADE,
  player_id UUID        NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_team_player UNIQUE (team_id, player_id)
);

-- ------------------------------------------------------------------------------
-- Function: enforce_doubles_team_size (Issue 3 / Rev 14)
-- Doubles teams must have EXACTLY two members for the badminton MVP.
-- Substitutions and larger rosters are not supported in this milestone.
-- Deferred to Milestone 4+ if squad/substitution rules are introduced.
--
-- INSERT path: reject if the team already has 2 or more members.
-- UPDATE path: if team_id changes, treat as remove-from-old + add-to-new;
--   reject if the NEW team already has 2 or more members.
-- Locks the parent team row(s) FOR UPDATE to serialize concurrent inserts attempting
-- to add a member at the same time. When moving between teams (OLD.team_id <> NEW.team_id),
-- locks both teams in deterministic UUID order (LEAST, GREATEST) to prevent deadlocks.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_doubles_team_size()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_count       INTEGER;
BEGIN
  -- Acquire row-level lock on the parent team(s) to serialize concurrent membership modifications
  -- When updating team_id, both OLD and NEW teams are affected; lock in deterministic UUID order to prevent deadlocks
  IF TG_OP = 'UPDATE' AND OLD.team_id IS DISTINCT FROM NEW.team_id THEN
    IF OLD.team_id < NEW.team_id THEN
      PERFORM 1 FROM public.teams WHERE id = OLD.team_id FOR UPDATE;
      PERFORM 1 FROM public.teams WHERE id = NEW.team_id FOR UPDATE;
    ELSE
      PERFORM 1 FROM public.teams WHERE id = NEW.team_id FOR UPDATE;
      PERFORM 1 FROM public.teams WHERE id = OLD.team_id FOR UPDATE;
    END IF;
  ELSE
    PERFORM 1 FROM public.teams WHERE id = NEW.team_id FOR UPDATE;
  END IF;

  -- Count existing members in the receiving team
  IF TG_OP = 'UPDATE' AND OLD.team_id = NEW.team_id THEN
    -- Same team: exclude the current row from the count
    SELECT COUNT(*) INTO v_count
    FROM public.team_players
    WHERE team_id = NEW.team_id AND id <> OLD.id;
  ELSE
    SELECT COUNT(*) INTO v_count
    FROM public.team_players
    WHERE team_id = NEW.team_id;
  END IF;

  IF v_count >= 2 THEN
    RAISE EXCEPTION
      'Team Size Violation: Team % already has % member(s). '
      'Doubles teams are limited to exactly 2 players in the current MVP. '
      'Remove an existing member before adding a new one.',
      NEW.team_id, v_count;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_enforce_doubles_team_size
  BEFORE INSERT OR UPDATE ON public.team_players
  FOR EACH ROW EXECUTE FUNCTION public.enforce_doubles_team_size();

-- ------------------------------------------------------------------------------
-- Function: protect_active_team_player_membership (Rev 3 / Rev 10 / Rev 14)
-- Prevents removing or re-assigning a player from a team when that player+team
-- combination is referenced in an active or scheduled match participant row.
--
-- DELETE path: block if OLD membership is in an active or scheduled fixture.
-- UPDATE path: fires only when team_id OR player_id actually changes.
--   Checks the OLD (team_id, player_id) pair against active fixtures.
--
-- CONCURRENCY STRATEGY (Rev 14):
-- 1. Registration vs Membership Removal Serialization:
--    When a team_players row is deleted or updated to a different team/player,
--    the trigger locks the parent teams row(s) FOR UPDATE before checking active fixtures.
--    This establishes the exact same serialization lock held by validate_registration_integrity().
--    Consequently, concurrent registration validation and membership removal on the same
--    team serialize strictly on the teams row lock:
--      • If removal tx locks teams first: registration tx blocks, then unblocks and observes
--        the reduced member count, rejecting incomplete active registrations.
--      • If registration tx locks teams first: removal tx blocks until registration commits.
--
-- 2. Lock Ordering & Engine Interaction:
--    PostgreSQL engine locks the target team_players row exclusively before firing BEFORE
--    DELETE/UPDATE triggers. Inside the trigger, teams row(s) are locked FOR UPDATE.
--    Therefore, the lock acquisition order in this path is:
--      Step 1: team_players row lock (engine level)
--      Step 2: teams row lock(s) (trigger level, in deterministic UUID order if 2 teams)
--    To eliminate potential lock inversion deadlocks, validate_match_participant_integrity()
--    strictly follows this same order: it locks team_players rows FOR UPDATE first (in
--    player_id ASC order), and subsequently locks teams FOR SHARE.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_active_team_player_membership()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  -- DELETE path
  IF TG_OP = 'DELETE' THEN
    -- Lock parent team row FOR UPDATE to serialize with concurrent doubles registration validation
    PERFORM 1 FROM public.teams WHERE id = OLD.team_id FOR UPDATE;

    IF EXISTS (
      SELECT 1
        FROM public.match_participants mp
        JOIN public.matches m ON mp.match_id = m.id
       WHERE mp.team_id = OLD.team_id
         AND (mp.player_1_id = OLD.player_id OR mp.player_2_id = OLD.player_id)
         AND m.status IN ('scheduled', 'ready', 'live', 'paused')
    ) THEN
      RAISE EXCEPTION
        'Cannot remove player % from team %: this partnership is assigned to an active or scheduled match fixture.',
        OLD.player_id, OLD.team_id;
    END IF;
    RETURN OLD;
  END IF;

  -- UPDATE path
  IF TG_OP = 'UPDATE' THEN
    -- Skip validation when neither identifying column changed
    IF OLD.team_id = NEW.team_id AND OLD.player_id = NEW.player_id THEN
      RETURN NEW;
    END IF;

    -- Lock parent team(s) FOR UPDATE in deterministic UUID order to serialize with registration validation
    IF OLD.team_id IS DISTINCT FROM NEW.team_id THEN
      IF OLD.team_id < NEW.team_id THEN
        PERFORM 1 FROM public.teams WHERE id = OLD.team_id FOR UPDATE;
        PERFORM 1 FROM public.teams WHERE id = NEW.team_id FOR UPDATE;
      ELSE
        PERFORM 1 FROM public.teams WHERE id = NEW.team_id FOR UPDATE;
        PERFORM 1 FROM public.teams WHERE id = OLD.team_id FOR UPDATE;
      END IF;
    ELSE
      PERFORM 1 FROM public.teams WHERE id = OLD.team_id FOR UPDATE;
    END IF;

    IF EXISTS (
      SELECT 1
        FROM public.match_participants mp
        JOIN public.matches m ON mp.match_id = m.id
       WHERE mp.team_id = OLD.team_id
         AND (mp.player_1_id = OLD.player_id OR mp.player_2_id = OLD.player_id)
         AND m.status IN ('scheduled', 'ready', 'live', 'paused')
    ) THEN
      RAISE EXCEPTION
        'Cannot update team membership: player % in team % is assigned to an active or scheduled match fixture. '
        'Complete or cancel the fixture before changing membership.',
        OLD.player_id, OLD.team_id;
    END IF;

    RETURN NEW;
  END IF;

  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_protect_team_player_membership
  BEFORE DELETE OR UPDATE ON public.team_players
  FOR EACH ROW EXECUTE FUNCTION public.protect_active_team_player_membership();

-- ------------------------------------------------------------------------------
-- 2.7 tournament_registrations
-- Formal registration records into tournament categories.
-- Composite FK guarantees category belongs to the specified tournament.
-- Partial unique indexes allow re-registration after withdrawal or rejection.
-- ------------------------------------------------------------------------------
CREATE TABLE public.tournament_registrations (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id       UUID        NOT NULL,
  category_id         UUID        NOT NULL,
  player_id           UUID        REFERENCES public.players(id) ON DELETE CASCADE,
  team_id             UUID        REFERENCES public.teams(id)   ON DELETE CASCADE,
  registration_type   VARCHAR(20) NOT NULL CHECK (registration_type IN ('singles', 'doubles')),
  status              VARCHAR(30) NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending', 'approved', 'rejected', 'withdrawn', 'waitlist')),
  seed                INTEGER     CHECK (seed > 0),
  entry_fee_paid      BOOLEAN     NOT NULL DEFAULT FALSE,
  payment_reference   VARCHAR(100),
  registered_by       UUID        REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes               TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Composite FK: Enforces category belongs to the specified tournament
  CONSTRAINT fk_registration_tournament_category
    FOREIGN KEY (tournament_id, category_id)
    REFERENCES public.tournament_categories(tournament_id, id)
    ON DELETE CASCADE,
  -- Participant structure validation: exactly one of player_id or team_id
  CONSTRAINT chk_registration_participant CHECK (
    (registration_type = 'singles' AND player_id IS NOT NULL AND team_id IS NULL) OR
    (registration_type = 'doubles' AND team_id  IS NOT NULL AND player_id IS NULL)
  )
);

CREATE TRIGGER set_tournament_registrations_updated_at
  BEFORE UPDATE ON public.tournament_registrations
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Partial unique indexes: allow re-registration after rejection or withdrawal
CREATE UNIQUE INDEX uq_active_player_category_registration
  ON public.tournament_registrations (category_id, player_id)
  WHERE player_id IS NOT NULL AND status NOT IN ('rejected', 'withdrawn');

CREATE UNIQUE INDEX uq_active_team_category_registration
  ON public.tournament_registrations (category_id, team_id)
  WHERE team_id IS NOT NULL AND status NOT IN ('rejected', 'withdrawn');

-- ------------------------------------------------------------------------------
-- Function: validate_registration_integrity (Rev 7 / Rev 13 / Rev 14)
-- Runs BEFORE INSERT OR UPDATE on tournament_registrations.
-- Validates:
--   1. Category resolution: acquires FOR SHARE on tournament_categories to serialize
--      with concurrent protect_category_type_change() updates.
--   2. Doubles: team belongs to the same tournament as the registration.
--   3. Doubles: team.category matches tournament_categories.category for the
--      registered category — uses the strongest available relational path.
--   4. Doubles: team must have EXACTLY two distinct members when creating or maintaining
--      an active registration ('pending', 'approved', 'waitlist').
--      Allows transitioning to 'rejected' or 'withdrawn' even if the team is incomplete (< 2).
--      Locks the parent team row FOR UPDATE to serialize with concurrent membership
--      modifications (enforce_doubles_team_size, protect_active_team_player_membership).
--   5. Singles: tournament_categories.category must be a singles-type division.
-- Preserves the existing declarative chk_registration_participant check and
-- partial unique index behaviour.
--
-- CONCURRENCY STRATEGY (Rev 14):
--   • Category lock: FOR SHARE on tournament_categories prevents concurrent category
--     mutations from altering the category type during registration.
--   • Team lock: FOR UPDATE on teams serializes with membership INSERT, DELETE, and
--     UPDATE operations on team_players, which all acquire FOR UPDATE on the parent team(s).
--   • Registration vs Membership Removal:
--     - If registration tx locks team first: counts 2 members, inserts active registration,
--       and commits. A concurrent delete tx then locks the team and completes.
--     - If membership removal tx locks team first: removes player, commits. Registration tx
--       acquires team lock, counts 1 member, and rejects with descriptive exception.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_registration_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_category_type    VARCHAR(50);
  v_team_tournament  UUID;
  v_team_category    VARCHAR(50);
  v_member_count     INTEGER;
  -- Singles category types (categories that require a single player, not a team)
  c_singles_types    CONSTANT TEXT[] := ARRAY[
    'mens_singles', 'womens_singles', 'boys_singles_u19', 'girls_singles_u19'
  ];
BEGIN
  -- Resolve the category type for the registered category
  -- Acquire FOR SHARE lock to serialize with concurrent protect_category_type_change()
  SELECT category INTO v_category_type
  FROM public.tournament_categories
  WHERE id = NEW.category_id
    AND tournament_id = NEW.tournament_id
  FOR SHARE;

  -- category_id must belong to this tournament (also enforced by composite FK,
  -- but explicit check gives a descriptive error message)
  IF v_category_type IS NULL THEN
    RAISE EXCEPTION
      'Registration Integrity: Category % does not exist in tournament %.',
      NEW.category_id, NEW.tournament_id;
  END IF;

  IF NEW.registration_type = 'doubles' THEN
    -- Lock parent team row FOR UPDATE to serialize concurrent membership changes
    -- Both membership additions (enforce_doubles_team_size) and removals/updates
    -- (protect_active_team_player_membership) acquire this same lock.
    PERFORM 1 FROM public.teams WHERE id = NEW.team_id FOR UPDATE;

    -- 1. Team must belong to the same tournament
    SELECT tournament_id, category INTO v_team_tournament, v_team_category
    FROM public.teams
    WHERE id = NEW.team_id;

    IF v_team_tournament IS DISTINCT FROM NEW.tournament_id THEN
      RAISE EXCEPTION
        'Registration Integrity: Team % belongs to tournament %, not %.',
        NEW.team_id, v_team_tournament, NEW.tournament_id;
    END IF;

    -- 2. Team category must match the registered category type
    IF v_team_category IS DISTINCT FROM v_category_type THEN
      RAISE EXCEPTION
        'Registration Integrity: Team % has category "%" but the registered category is "%".',
        NEW.team_id, v_team_category, v_category_type;
    END IF;

    -- 3. Complete-team check:
    --    Active registrations ('pending', 'approved', 'waitlist') require EXACTLY 2 members.
    --    Terminal/inactive statuses ('rejected', 'withdrawn') are permitted even if the
    --    team is now incomplete, allowing organizers to reject or athletes to withdraw.
    IF NEW.status NOT IN ('rejected', 'withdrawn') THEN
      SELECT COUNT(*) INTO v_member_count
      FROM public.team_players
      WHERE team_id = NEW.team_id;

      IF v_member_count <> 2 THEN
        RAISE EXCEPTION
          'Registration Integrity: Doubles team % has % member(s) but must have exactly 2 '
          'for active registration (status: "%"). Add both players to the team first.',
          NEW.team_id, v_member_count, NEW.status;
      END IF;
    END IF;

  ELSIF NEW.registration_type = 'singles' THEN
    -- 4. Singles registrations must be for a singles-type category
    IF NOT (v_category_type = ANY(c_singles_types)) THEN
      RAISE EXCEPTION
        'Registration Integrity: Category "%" is not a singles category. '
        'Singles registrations are only valid for: %.',
        v_category_type, array_to_string(c_singles_types, ', ');
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_registration_integrity
  BEFORE INSERT OR UPDATE ON public.tournament_registrations
  FOR EACH ROW EXECUTE FUNCTION public.validate_registration_integrity();

-- ------------------------------------------------------------------------------
-- 2.8 courts
-- Physical court stations within a tournament venue.
-- current_match_id is a denormalized pointer, kept in sync by trigger.
-- Composite UNIQUE (tournament_id, id) enables composite FK scoping in matches.
-- The forward FK courts.current_match_id → matches.id is added after matches
-- and is declared DEFERRABLE INITIALLY DEFERRED to handle the circular reference.
-- ------------------------------------------------------------------------------
CREATE TABLE public.courts (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id    UUID        NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  name             VARCHAR(100) NOT NULL,
  court_number     INTEGER      NOT NULL CHECK (court_number > 0),
  is_available     BOOLEAN      NOT NULL DEFAULT TRUE,
  current_match_id UUID,       -- Forward reference; constraint added after matches table
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_tournament_court_number UNIQUE (tournament_id, court_number),
  CONSTRAINT uq_tournament_court_id     UNIQUE (tournament_id, id)
);

CREATE TRIGGER set_courts_updated_at
  BEFORE UPDATE ON public.courts
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ------------------------------------------------------------------------------
-- 2.9 matches
-- Fixtures, schedules, and live state summaries.
-- Authoritative side of the court allocation relationship.
-- Composite foreign keys preserve tournament ownership integrity:
--   fk_matches_tournament_category — ON DELETE RESTRICT (preserve bracket integrity)
--   fk_matches_tournament_court    — ON DELETE SET NULL (court_id) only (PG 15+)
-- ------------------------------------------------------------------------------
CREATE TABLE public.matches (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id  UUID        NOT NULL,
  category_id    UUID,
  category       VARCHAR(50) NOT NULL,
  match_type     VARCHAR(20) NOT NULL DEFAULT 'singles'
                   CHECK (match_type IN ('singles', 'doubles')),
  round_name     VARCHAR(100) NOT NULL,
  match_number   INTEGER      NOT NULL CHECK (match_number > 0),
  court_id       UUID,
  scheduled_time TIMESTAMPTZ  NOT NULL,
  start_time     TIMESTAMPTZ,
  end_time       TIMESTAMPTZ,
  status         VARCHAR(50)  NOT NULL DEFAULT 'scheduled'
                   CHECK (status IN ('scheduled', 'ready', 'live', 'paused', 'completed', 'cancelled')),
  scorer_id      UUID         REFERENCES public.profiles(id) ON DELETE SET NULL,
  scorer_name    VARCHAR(255),
  current_game   INTEGER      NOT NULL DEFAULT 1 CHECK (current_game BETWEEN 1 AND 3),
  winner_side    VARCHAR(5)   CHECK (winner_side IN ('A', 'B')),
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  -- Composite FK: Enforces category belongs to the specified tournament.
  -- ON DELETE RESTRICT: a category with active fixtures cannot be deleted.
  CONSTRAINT fk_matches_tournament_category
    FOREIGN KEY (tournament_id, category_id)
    REFERENCES public.tournament_categories(tournament_id, id)
    ON DELETE RESTRICT,
  -- Composite FK: Enforces court belongs to the specified tournament.
  -- ON DELETE SET NULL (court_id): deleting a court nullifies only court_id,
  -- leaving tournament_id intact (PostgreSQL 15+ column-specific SET NULL).
  CONSTRAINT fk_matches_tournament_court
    FOREIGN KEY (tournament_id, court_id)
    REFERENCES public.courts(tournament_id, id)
    ON DELETE SET NULL (court_id),
  CONSTRAINT chk_match_times CHECK (end_time IS NULL OR start_time IS NULL OR end_time >= start_time),
  CONSTRAINT uq_tournament_match_id UNIQUE (tournament_id, id)
);

CREATE TRIGGER set_matches_updated_at
  BEFORE UPDATE ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ------------------------------------------------------------------------------
-- Function: validate_match_category_consistency (Issue 4 / Rev 14 / Rev 15)
-- Runs BEFORE INSERT OR UPDATE OF category_id, category, match_type ON matches.
-- Enforces:
--   1. Internal consistency among matches.category_id, matches.category, and
--      matches.match_type, using tournament_categories as authoritative.
--   2. Match Integrity Protection (Rev 15): On UPDATE, prevents incompatible
--      changes to category_id, category, or match_type when participant records
--      already exist in match_participants. Unrelated updates (scheduling,
--      scoring, court assignment, status) bypass this check completely.
--
-- Rules when category_id IS NOT NULL:
--   (a) matches.category must equal tournament_categories.category for category_id.
--       The denormalized category column must not diverge from the FK target.
--   (b) match_type must be compatible with the category type:
--       - Singles categories (mens_singles, womens_singles, boys_singles_u19,
--         girls_singles_u19) → match_type MUST be 'singles'.
--       - Doubles categories (mens_doubles, womens_doubles, mixed_doubles)
--         → match_type MUST be 'doubles'.
--       - 'open' category → match_type may be either 'singles' or 'doubles'.
--
-- Rules when category_id IS NULL (open draw):
--   matches.category is treated as a free-form label (not validated against the
--   tournament_categories table). match_type remains independently validated by
--   the matches table CHECK constraint.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_match_category_consistency()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_cat_type        VARCHAR(50);
  c_singles_cats    CONSTANT TEXT[] := ARRAY['mens_singles','womens_singles','boys_singles_u19','girls_singles_u19'];
  c_doubles_cats    CONSTANT TEXT[] := ARRAY['mens_doubles','womens_doubles','mixed_doubles'];
BEGIN
  -- 1. Match Integrity Protection (Rev 15):
  --    On UPDATE, changing match_type is strictly forbidden if any participant records already exist.
  IF TG_OP = 'UPDATE' AND OLD.match_type IS DISTINCT FROM NEW.match_type THEN
    IF EXISTS (SELECT 1 FROM public.match_participants WHERE match_id = OLD.id) THEN
      RAISE EXCEPTION
        'Match Modification Error: Cannot change match_type from "%" to "%" on match % '
        'because participant records are already assigned. Remove participants before changing match type.',
        OLD.match_type, NEW.match_type, OLD.id;
    END IF;
  END IF;

  -- 2. If category_id is assigned, validate internal consistency with tournament_categories
  IF NEW.category_id IS NOT NULL THEN
    -- Resolve the authoritative category type
    -- Acquire FOR SHARE lock to serialize with concurrent protect_category_type_change()
    SELECT category INTO v_cat_type
    FROM public.tournament_categories
    WHERE id = NEW.category_id
      AND tournament_id = NEW.tournament_id
    FOR SHARE;

    IF v_cat_type IS NULL THEN
      -- The composite FK fk_matches_tournament_category will also reject this,
      -- but raise a descriptive error here first.
      RAISE EXCEPTION
        'Match Category Error: Category % does not exist in tournament %.',
        NEW.category_id, NEW.tournament_id;
    END IF;

    -- (a) Denormalized category column must agree with the FK target
    IF NEW.category IS DISTINCT FROM v_cat_type THEN
      RAISE EXCEPTION
        'Match Category Error: matches.category "%" does not match tournament_categories.category "%" for category_id %.',
        NEW.category, v_cat_type, NEW.category_id;
    END IF;

    -- (b) match_type must be compatible with the category type
    IF v_cat_type = ANY(c_singles_cats) AND NEW.match_type <> 'singles' THEN
      RAISE EXCEPTION
        'Match Type Error: Category "%" requires match_type = ''singles'', got "%".',
        v_cat_type, NEW.match_type;
    END IF;

    IF v_cat_type = ANY(c_doubles_cats) AND NEW.match_type <> 'doubles' THEN
      RAISE EXCEPTION
        'Match Type Error: Category "%" requires match_type = ''doubles'', got "%".',
        v_cat_type, NEW.match_type;
    END IF;
  END IF;

  -- 3. Match Integrity Protection (Rev 15):
  --    On UPDATE, changing category_id or category label requires that existing participants
  --    remain fully compatible with the new category.
  IF TG_OP = 'UPDATE' AND (
       OLD.category_id IS DISTINCT FROM NEW.category_id OR
       OLD.category    IS DISTINCT FROM NEW.category
  ) THEN
    IF NEW.match_type = 'doubles' THEN
      IF NEW.category_id IS NOT NULL THEN
        -- In category-draw doubles: all assigned teams must match the new category type
        IF EXISTS (
          SELECT 1
          FROM public.match_participants mp
          JOIN public.teams t ON mp.team_id = t.id
          WHERE mp.match_id = OLD.id
            AND mp.is_team = TRUE
            AND t.category IS DISTINCT FROM v_cat_type
        ) THEN
          RAISE EXCEPTION
            'Match Modification Error: Cannot change category of match % to "%" (category_id: %) '
            'because assigned doubles team(s) have incompatible category. Remove participants before changing category.',
            OLD.id, v_cat_type, NEW.category_id;
        END IF;
      ELSE
        -- In open-draw doubles: all assigned teams must belong to recognised doubles categories
        IF EXISTS (
          SELECT 1
          FROM public.match_participants mp
          JOIN public.teams t ON mp.team_id = t.id
          WHERE mp.match_id = OLD.id
            AND mp.is_team = TRUE
            AND NOT (t.category = ANY(c_doubles_cats))
        ) THEN
          RAISE EXCEPTION
            'Match Modification Error: Cannot change match % to open-draw because assigned team(s) '
            'do not have a recognised doubles category. Remove participants before changing category.',
            OLD.id;
        END IF;
      END IF;
    ELSIF NEW.match_type = 'singles' THEN
      -- In singles: ensure no team participant exists
      IF EXISTS (
        SELECT 1 FROM public.match_participants mp
        WHERE mp.match_id = OLD.id AND mp.is_team = TRUE
      ) THEN
        RAISE EXCEPTION
          'Match Modification Error: Cannot assign singles category to match % with team participants.',
          OLD.id;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_match_category_consistency
  BEFORE INSERT OR UPDATE OF category_id, category, match_type ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.validate_match_category_consistency();

-- Circular reference resolved after matches table exists.
-- courts.current_match_id is a denormalized pointer, kept in sync by trigger.
--
-- COMPOSITE FK (Rev 6):
-- The constraint references matches(tournament_id, id) rather than matches(id) alone.
-- This guarantees courts.tournament_id = matches.tournament_id, preventing a court
-- from pointing to a live match that belongs to a different tournament.
-- Requires UNIQUE (tournament_id, id) on matches — already defined as uq_tournament_match_id.
-- DEFERRABLE INITIALLY DEFERRED: allows the pointer to be temporarily NULL or inconsistent
-- within a transaction (e.g., creating a court and assigning a live match atomically).
-- ON DELETE SET NULL: match deletion clears the pointer; tournament integrity is preserved
-- because the trigger sync_court_match_status keeps the pointer consistent at runtime.
ALTER TABLE public.courts
  ADD CONSTRAINT fk_courts_current_match
  FOREIGN KEY (tournament_id, current_match_id)
  REFERENCES public.matches(tournament_id, id)
  ON DELETE SET NULL (current_match_id)
  DEFERRABLE INITIALLY DEFERRED;

-- Prevent multiple LIVE matches from occupying the same court simultaneously
CREATE UNIQUE INDEX uq_single_active_match_per_court
  ON public.matches (court_id)
  WHERE status = 'live';

-- Prevent one match from being registered as the current match on multiple courts
CREATE UNIQUE INDEX uq_single_court_per_current_match
  ON public.courts (current_match_id)
  WHERE current_match_id IS NOT NULL;

-- ------------------------------------------------------------------------------
-- Function: sync_court_match_status
-- Keeps courts.current_match_id synchronized with the authoritative matches table.
-- Handles INSERT (live), UPDATE (transitions in/out of live or court swap), DELETE.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sync_court_match_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  -- INSERT: match created already in live status
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'live' AND NEW.court_id IS NOT NULL THEN
      UPDATE public.courts
      SET current_match_id = NEW.id
      WHERE id = NEW.court_id;
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE: status or court_id changed
  IF TG_OP = 'UPDATE' THEN
    -- Match transitions to live (or stays live but switches court)
    IF NEW.status = 'live' AND (OLD.status <> 'live' OR OLD.court_id IS DISTINCT FROM NEW.court_id) THEN
      -- Clear the old court pointer if the match was live on a different court
      IF OLD.status = 'live' AND OLD.court_id IS NOT NULL THEN
        UPDATE public.courts SET current_match_id = NULL WHERE id = OLD.court_id;
      END IF;
      -- Set new court pointer
      IF NEW.court_id IS NOT NULL THEN
        UPDATE public.courts SET current_match_id = NEW.id WHERE id = NEW.court_id;
      END IF;
    END IF;

    -- Match leaves live status (completed, paused, cancelled, etc.)
    IF OLD.status = 'live' AND NEW.status <> 'live' THEN
      UPDATE public.courts
      SET current_match_id = NULL
      WHERE current_match_id = OLD.id;
    END IF;

    RETURN NEW;
  END IF;

  -- DELETE: clean up any stale court pointer
  IF TG_OP = 'DELETE' THEN
    UPDATE public.courts
    SET current_match_id = NULL
    WHERE current_match_id = OLD.id;
    RETURN OLD;
  END IF;

  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_sync_court_match_status
  AFTER INSERT OR UPDATE OF status, court_id OR DELETE ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.sync_court_match_status();

-- ------------------------------------------------------------------------------
-- 2.10 match_participants
-- Side A and Side B competitor rosters for each match.
-- Declarative check handles singles/doubles structure.
-- Trigger validate_match_participant_integrity enforces:
--   • Type consistency (singles vs doubles)
--   • Team tournament scope
--   • Team category matches match category (C4)
--   • Both players are members of the referenced team
-- ------------------------------------------------------------------------------
CREATE TABLE public.match_participants (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id   UUID        NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  side       VARCHAR(5)  NOT NULL CHECK (side IN ('A', 'B')),
  name       VARCHAR(255) NOT NULL,
  is_team    BOOLEAN      NOT NULL DEFAULT FALSE,
  player_1_id UUID       NOT NULL REFERENCES public.players(id) ON DELETE RESTRICT,
  player_2_id UUID                REFERENCES public.players(id) ON DELETE RESTRICT, -- doubles only
  team_id    UUID                REFERENCES public.teams(id)   ON DELETE RESTRICT,  -- doubles only
  seed       INTEGER      CHECK (seed > 0),
  country    VARCHAR(100),
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_match_side UNIQUE (match_id, side),
  -- Declarative: singles has 1 player; doubles has 2 distinct players and a team reference
  CONSTRAINT chk_participant_structure CHECK (
    (is_team = FALSE AND player_2_id IS NULL AND team_id IS NULL) OR
    (is_team = TRUE  AND player_2_id IS NOT NULL AND team_id IS NOT NULL AND player_1_id <> player_2_id)
  )
);

-- ------------------------------------------------------------------------------
-- Function: validate_match_participant_integrity (Rev 4 / Rev 13 / Rev 14)
-- Runs BEFORE INSERT OR UPDATE on match_participants.
-- Checks:
--   1. match_type must align with is_team flag.
--   2. Both players must be registered members of the referenced team (doubles).
--      Locks team_players rows in deterministic (player_id ASC) order to prevent
--      deadlocks when concurrent transactions assign pairs in opposite order.
--   3. Team must belong to the same tournament as the match (doubles).
--      Acquires FOR SHARE on teams, conforming to global lock order (team_players -> teams)
--      and serializing with protect_team_category_change().
--   4. Team category must be compatible with the match's category or match_type.
--      Acquires FOR SHARE on tournament_categories, serializing with protect_category_type_change().
--
-- OPEN-DRAW POLICY (Issue 3):
-- When matches.category_id IS NULL the match is an open-draw or invitational
-- fixture not tied to a specific tournament category division.
-- Policy: matches.category is a free-form display label; it is not validated
-- against tournament_categories. match_type (singles/doubles) remains the
-- authoritative indicator and must still agree with the participant structure.
-- For doubles participants in an open-draw match, teams.category must be a
-- doubles-type category (mens_doubles, womens_doubles, or mixed_doubles).
-- A team registered as a singles category MUST NOT participate in a doubles
-- match even in open draw — this prevents accidentally enrolling a singles
-- player pair that was incorrectly modelled as a team.
--
-- CONCURRENCY STRATEGY (Rev 14 / Rev 15):
-- Global lock acquisition sequence in this trigger:
--   Step 1: matches row FOR SHARE (serializes with concurrent match category/type changes)
--   Step 2: team_players rows FOR UPDATE (in player_id ASC order via single ordered cursor)
--   Step 3: teams row FOR SHARE (serializes with protect_team_category_change)
--   Step 4: tournament_categories row FOR SHARE (if category_id IS NOT NULL)
--
-- Lock ordering invariants:
--   • Step 1 precedes Step 2, 3, 4: matches is locked first across both match update
--     and participant assignment transactions, ensuring strict serialization without deadlocks.
--   • Step 2 precedes Step 3: matches the lock order of protect_active_team_player_membership()
--     (where PostgreSQL engine locks team_players before trigger locks teams FOR UPDATE).
-- This strictly prevents lock-inversion deadlocks across all domains.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_match_participant_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_match_type          VARCHAR(20);
  v_tournament_id       UUID;
  v_category_id         UUID;
  v_team_tournament_id  UUID;
  v_match_category_type VARCHAR(50);
  v_team_category_type  VARCHAR(50);
  v_p1_found            BOOLEAN := FALSE;
  v_p2_found            BOOLEAN := FALSE;
  v_tp                  RECORD;
  c_doubles_cats        CONSTANT TEXT[] := ARRAY['mens_doubles','womens_doubles','mixed_doubles'];
BEGIN
  -- Retrieve parent match details
  -- Acquire FOR SHARE lock on the matches row to serialize with concurrent
  -- category/type mutations from validate_match_category_consistency()
  SELECT match_type, tournament_id, category_id
    INTO v_match_type, v_tournament_id, v_category_id
  FROM public.matches
  WHERE id = NEW.match_id
  FOR SHARE;

  -- 1. Singles vs Doubles type consistency
  IF v_match_type = 'singles' AND NEW.is_team THEN
    RAISE EXCEPTION 'Match Type Mismatch: Cannot assign a doubles team to singles match %.', NEW.match_id;
  END IF;

  IF v_match_type = 'doubles' AND NOT NEW.is_team THEN
    RAISE EXCEPTION 'Match Type Mismatch: Doubles match % requires a team participant.', NEW.match_id;
  END IF;

  -- 2, 3, 4. Doubles-specific validations
  IF NEW.is_team THEN

    -- 2. Both players must be registered members of the team.
    --    Acquire FOR UPDATE locks in ascending player_id order first to:
    --    (a) eliminate deadlocks between concurrent participant assignments with opposite player ordering,
    --    (b) conform to the global lock order (team_players -> teams), eliminating lock inversion
    --        with protect_active_team_player_membership().
    FOR v_tp IN
      SELECT id, player_id
        FROM public.team_players
       WHERE team_id = NEW.team_id
         AND player_id IN (NEW.player_1_id, NEW.player_2_id)
       ORDER BY player_id   -- deterministic global lock order
       FOR UPDATE
    LOOP
      IF v_tp.player_id = NEW.player_1_id THEN v_p1_found := TRUE; END IF;
      IF v_tp.player_id = NEW.player_2_id THEN v_p2_found := TRUE; END IF;
    END LOOP;

    IF NOT v_p1_found THEN
      RAISE EXCEPTION
        'Team Membership Error: Player 1 (%) is not a member of team %.',
        NEW.player_1_id, NEW.team_id;
    END IF;

    IF NOT v_p2_found THEN
      RAISE EXCEPTION
        'Team Membership Error: Player 2 (%) is not a member of team %.',
        NEW.player_2_id, NEW.team_id;
    END IF;

    -- 3. Team must belong to the same tournament.
    --    Acquire FOR SHARE lock on teams to serialize with protect_team_category_change().
    SELECT tournament_id, category
      INTO v_team_tournament_id, v_team_category_type
    FROM public.teams
    WHERE id = NEW.team_id
    FOR SHARE;

    IF v_team_tournament_id IS DISTINCT FROM v_tournament_id THEN
      RAISE EXCEPTION
        'Tournament Scoping Error: Team % belongs to tournament %, not %.',
        NEW.team_id, v_team_tournament_id, v_tournament_id;
    END IF;

    -- 4. Team category must be compatible with the match's category.
    IF v_category_id IS NOT NULL THEN
      -- Category-draw: team.category must exactly match the tournament_categories.category.
      -- Acquire FOR SHARE lock on tournament_categories to serialize with protect_category_type_change().
      SELECT category INTO v_match_category_type
      FROM public.tournament_categories
      WHERE id = v_category_id
        AND tournament_id = v_tournament_id
      FOR SHARE;

      IF v_match_category_type IS NOT NULL
         AND v_team_category_type IS DISTINCT FROM v_match_category_type THEN
        RAISE EXCEPTION
          'Category Mismatch: Team % has category "%" but match % belongs to category "%".',
          NEW.team_id, v_team_category_type, NEW.match_id, v_match_category_type;
      END IF;
    ELSE
      -- Open-draw (category_id IS NULL): match_type is authoritative.
      -- The team's category must be a recognised doubles type.
      -- A singles-category team must not participate in a doubles open-draw match.
      IF NOT (v_team_category_type = ANY(c_doubles_cats)) THEN
        RAISE EXCEPTION
          'Open-Draw Category Error: Team % has category "%" which is not a doubles category. '
          'Only doubles-type teams (mens_doubles, womens_doubles, mixed_doubles) '
          'may be assigned to a doubles open-draw match.',
          NEW.team_id, v_team_category_type;
      END IF;
    END IF;

  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_match_participant_integrity
  BEFORE INSERT OR UPDATE ON public.match_participants
  FOR EACH ROW EXECUTE FUNCTION public.validate_match_participant_integrity();

-- ------------------------------------------------------------------------------
-- 2.11 match_games
-- Game-by-game scores for each fixture (Games 1, 2, and 3).
-- ------------------------------------------------------------------------------
CREATE TABLE public.match_games (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id         UUID        NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  game_number      INTEGER      NOT NULL CHECK (game_number BETWEEN 1 AND 3),
  side_a_score     INTEGER      NOT NULL DEFAULT 0 CHECK (side_a_score >= 0 AND side_a_score <= 30),
  side_b_score     INTEGER      NOT NULL DEFAULT 0 CHECK (side_b_score >= 0 AND side_b_score <= 30),
  winner_side      VARCHAR(5)   CHECK (winner_side IN ('A', 'B')),
  is_completed     BOOLEAN      NOT NULL DEFAULT FALSE,
  duration_seconds INTEGER      NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_match_game_number UNIQUE (match_id, game_number)
);

CREATE TRIGGER set_match_games_updated_at
  BEFORE UPDATE ON public.match_games
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ------------------------------------------------------------------------------
-- 2.12 score_events
-- Append-only scoring event log supporting idempotency, auditability, and undo.
--
-- Immutability:
--   trg_protect_score_events_immutability blocks all UPDATE and DELETE operations.
--   The only way to "undo" a point is to INSERT a new 'point_undone' event.
--
-- ON DELETE RESTRICT on match_id:
--   Matches with any recorded score events cannot be deleted. Prevents accidental
--   data loss and is consistent with append-only semantics.
--
-- Undo integrity (three layers):
--   Layer A: Composite FK (match_id, undone_event_id) → (match_id, id)
--            guarantees the target event belongs to the same match.
--   Layer B: Trigger validate_score_undo_event ensures:
--            • A 'point_undone' event cannot reference itself.
--            • Only 'point_awarded' events can be undone.
--   Layer C: Partial unique index uq_single_undo_per_point ensures each
--            'point_awarded' event can be undone at most once.
-- ------------------------------------------------------------------------------
CREATE TABLE public.score_events (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id        UUID        NOT NULL REFERENCES public.matches(id) ON DELETE RESTRICT,
  event_number    INTEGER      NOT NULL CHECK (event_number > 0),
  game_number     INTEGER      NOT NULL CHECK (game_number BETWEEN 1 AND 3),
  type            VARCHAR(50)  NOT NULL CHECK (type IN (
                    'point_awarded', 'point_undone', 'game_completed', 'match_completed',
                    'match_paused', 'match_resumed', 'court_side_swapped', 'service_fault',
                    'warning_card', 'timeout'
                  )),
  awarded_to      VARCHAR(5)   CHECK (awarded_to IN ('A', 'B')),
  side_a_score    INTEGER      NOT NULL CHECK (side_a_score >= 0 AND side_a_score <= 30),
  side_b_score    INTEGER      NOT NULL CHECK (side_b_score >= 0 AND side_b_score <= 30),
  server_side     VARCHAR(5)   NOT NULL CHECK (server_side IN ('A', 'B')),
  server_court    VARCHAR(10)  NOT NULL DEFAULT 'right' CHECK (server_court IN ('right', 'left')),
  description     TEXT         NOT NULL,
  is_undoable     BOOLEAN      NOT NULL DEFAULT TRUE,
  -- Explicit undo reference: restricted to the same match via composite FK
  undone_event_id UUID,
  idempotency_key VARCHAR(100),
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  created_by      UUID         REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT uq_match_event_number UNIQUE (match_id, event_number),
  -- Required by the composite FK below
  CONSTRAINT uq_match_event_id UNIQUE (match_id, id),
  -- Layer A: undone_event_id must reference an event in the SAME match
  CONSTRAINT fk_score_events_same_match_undo
    FOREIGN KEY (match_id, undone_event_id)
    REFERENCES public.score_events (match_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT chk_undo_event_reference CHECK (
    (type = 'point_undone' AND undone_event_id IS NOT NULL) OR
    (type <> 'point_undone' AND undone_event_id IS NULL)
  )
);

-- Layer C: Each point_awarded event can be undone at most once
CREATE UNIQUE INDEX uq_single_undo_per_point
  ON public.score_events (undone_event_id)
  WHERE undone_event_id IS NOT NULL;

-- Idempotency guard per match against network-retry duplicates
CREATE UNIQUE INDEX uq_match_idempotency_key
  ON public.score_events (match_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- Layer B: Validate undo event correctness before INSERT
CREATE OR REPLACE FUNCTION public.validate_score_undo_event()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_target_type VARCHAR(50);
BEGIN
  IF NEW.type = 'point_undone' THEN
    -- Cannot undo self
    IF NEW.undone_event_id = NEW.id THEN
      RAISE EXCEPTION 'Undo Validation Error: An event cannot undo itself (event %).', NEW.id;
    END IF;

    -- Target must be a 'point_awarded' event in the same match
    SELECT type INTO v_target_type
    FROM public.score_events
    WHERE id = NEW.undone_event_id AND match_id = NEW.match_id;

    IF v_target_type IS NULL THEN
      RAISE EXCEPTION
        'Undo Validation Error: Target event % does not exist in match %.',
        NEW.undone_event_id, NEW.match_id;
    END IF;

    IF v_target_type <> 'point_awarded' THEN
      RAISE EXCEPTION
        'Undo Validation Error: Only ''point_awarded'' events can be undone. Target event % is ''%''.',
        NEW.undone_event_id, v_target_type;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_score_undo_event
  BEFORE INSERT ON public.score_events
  FOR EACH ROW EXECUTE FUNCTION public.validate_score_undo_event();

-- Strictly enforce append-only immutability: block all UPDATE and DELETE
CREATE OR REPLACE FUNCTION public.prevent_score_event_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION
    'Score events are append-only. UPDATE and DELETE are strictly prohibited. '
    'Record a ''point_undone'' event instead.';
END;
$$;

CREATE TRIGGER trg_protect_score_events_immutability
  BEFORE UPDATE OR DELETE ON public.score_events
  FOR EACH ROW EXECUTE FUNCTION public.prevent_score_event_mutation();

-- ------------------------------------------------------------------------------
-- 2.13 commentaries
-- Match commentary and chronological timeline feed for spectators.
-- ------------------------------------------------------------------------------
CREATE TABLE public.commentaries (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id       UUID        NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  game_number    INTEGER      NOT NULL CHECK (game_number BETWEEN 1 AND 3),
  score_snapshot VARCHAR(50)  NOT NULL,
  text           TEXT         NOT NULL,
  type           VARCHAR(50)  NOT NULL DEFAULT 'auto'
                   CHECK (type IN ('auto', 'manual', 'highlight', 'milestone')),
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  created_by     UUID         REFERENCES public.profiles(id) ON DELETE SET NULL
);

-- ------------------------------------------------------------------------------
-- 2.14 audit_logs
-- Immutable administrative and security audit trail.
--
-- performed_by ON DELETE RESTRICT:
--   Prevents deleting a profile that has audit history. This avoids the trigger
--   conflict that would arise if ON DELETE SET NULL attempted to UPDATE an
--   immutable audit row. Profiles with audit history must be archived at the
--   application layer before any deletion is attempted.
-- performed_by_email snapshot:
--   Captures the actor's email at insert time for interpretability even if the
--   profile is later removed through an approved data-retention process.
-- ------------------------------------------------------------------------------
CREATE TABLE public.audit_logs (
  id                 UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  table_name         VARCHAR(100) NOT NULL,
  record_id          UUID         NOT NULL,
  action             VARCHAR(20)  NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')),
  old_data           JSONB,
  new_data           JSONB,
  performed_by       UUID         REFERENCES public.profiles(id) ON DELETE RESTRICT,
  performed_by_email VARCHAR(255),         -- Snapshot; preserved even if profile is removed
  ip_address         INET,
  user_agent         TEXT,
  created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Enforce absolute immutability on audit_logs
CREATE OR REPLACE FUNCTION public.prevent_audit_tampering()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'Audit logs are immutable. UPDATE and DELETE operations are strictly prohibited.';
END;
$$;

CREATE TRIGGER trg_protect_audit_logs_immutability
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_tampering();

-- Database-triggered audit logging for critical operational tables
CREATE OR REPLACE FUNCTION public.log_table_audit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_old_data           JSONB := NULL;
  v_new_data           JSONB := NULL;
  v_record_id          UUID;
  v_performed_by       UUID   := auth.uid();
  v_performed_by_email VARCHAR(255);
  v_ip_address         INET;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_record_id := OLD.id;
    v_old_data  := to_jsonb(OLD);
  ELSIF TG_OP = 'UPDATE' THEN
    v_record_id := NEW.id;
    v_old_data  := to_jsonb(OLD);
    v_new_data  := to_jsonb(NEW);
  ELSIF TG_OP = 'INSERT' THEN
    v_record_id := NEW.id;
    v_new_data  := to_jsonb(NEW);
  END IF;

  -- Snapshot the actor's email at the time of the operation
  IF v_performed_by IS NOT NULL THEN
    SELECT email INTO v_performed_by_email
    FROM public.profiles
    WHERE id = v_performed_by;
  END IF;

  -- Safe IP resolution from Supabase request headers
  BEGIN
    v_ip_address := (current_setting('request.headers', true)::json->>'x-forwarded-for')::inet;
  EXCEPTION WHEN OTHERS THEN
    v_ip_address := NULL;
  END;

  INSERT INTO public.audit_logs (
    table_name,
    record_id,
    action,
    old_data,
    new_data,
    performed_by,
    performed_by_email,
    ip_address
  )
  VALUES (
    TG_TABLE_NAME,
    v_record_id,
    TG_OP,
    v_old_data,
    v_new_data,
    v_performed_by,
    v_performed_by_email,
    v_ip_address
  );

  RETURN NULL;
END;
$$;

-- Attach audit triggers to critical operational tables
CREATE TRIGGER audit_tournaments
  AFTER INSERT OR UPDATE OR DELETE ON public.tournaments
  FOR EACH ROW EXECUTE FUNCTION public.log_table_audit();

CREATE TRIGGER audit_tournament_registrations
  AFTER INSERT OR UPDATE OR DELETE ON public.tournament_registrations
  FOR EACH ROW EXECUTE FUNCTION public.log_table_audit();

CREATE TRIGGER audit_matches
  AFTER INSERT OR UPDATE OR DELETE ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.log_table_audit();

-- ==============================================================================
-- 3. RESTRICTED PUBLIC VIEWS (PRIVACY PROTECTION) (C5)
--
-- Both views use security_invoker = true (PostgreSQL 15+).
-- This means the view executes with the permissions of the CALLING role rather
-- than the view owner. As a result:
--   • RLS policies on public.profiles and public.players (Milestone 3.3) apply
--     transparently — no additional security_barrier wrapper is needed.
--   • Until Milestone 3.3 policies are created, RLS default-deny prevents any
--     client from reading rows through these views.
-- PII columns (email, phone, date_of_birth) are excluded from the SELECT list
-- as a defence-in-depth measure independent of RLS.
-- ==============================================================================

-- 3.1 public_profiles — safe identity information only
-- Excluded: email, phone
CREATE OR REPLACE VIEW public.public_profiles
  WITH (security_invoker = true)
AS
  SELECT
    id,
    full_name,
    avatar_url,
    role,
    organization,
    created_at
  FROM public.profiles;

-- 3.2 public_players — athlete sporting records only
-- Excluded: email, phone, date_of_birth
CREATE OR REPLACE VIEW public.public_players
  WITH (security_invoker = true)
AS
  SELECT
    id,
    full_name,
    avatar_url,
    gender,
    city,
    country,
    player_identifier,
    ranking,
    seed,
    status,
    club,
    created_at
  FROM public.players;

-- Grant SELECT on the public views to both anon and authenticated roles.
-- Row visibility is controlled exclusively by RLS policies on the base tables
-- (Milestone 3.3). Until those policies exist, default-deny applies.
GRANT SELECT ON public.public_profiles TO anon, authenticated;
GRANT SELECT ON public.public_players  TO anon, authenticated;

-- ==============================================================================
-- 4. PERFORMANCE & CONCURRENCY INDEXES
-- ==============================================================================

-- Tournaments
CREATE INDEX idx_tournaments_status    ON public.tournaments(status);
CREATE INDEX idx_tournaments_dates     ON public.tournaments(start_date, end_date);
CREATE INDEX idx_tournaments_organizer ON public.tournaments(organizer_id);

-- Tournament Categories & Registrations
CREATE INDEX idx_categories_tournament     ON public.tournament_categories(tournament_id);
CREATE INDEX idx_registrations_tournament  ON public.tournament_registrations(tournament_id);
CREATE INDEX idx_registrations_category    ON public.tournament_registrations(category_id);
CREATE INDEX idx_registrations_player      ON public.tournament_registrations(player_id);
CREATE INDEX idx_registrations_status      ON public.tournament_registrations(status);

-- Players & Teams
CREATE INDEX idx_players_identifier  ON public.players(player_identifier);
CREATE INDEX idx_players_gender      ON public.players(gender);
CREATE INDEX idx_team_players_team   ON public.team_players(team_id);
CREATE INDEX idx_team_players_player ON public.team_players(player_id);

-- Courts & Matches
CREATE INDEX idx_courts_tournament   ON public.courts(tournament_id);
CREATE INDEX idx_matches_tournament  ON public.matches(tournament_id);
CREATE INDEX idx_matches_status      ON public.matches(status);
CREATE INDEX idx_matches_court       ON public.matches(court_id);
CREATE INDEX idx_matches_scheduled   ON public.matches(scheduled_time);
CREATE INDEX idx_matches_scorer      ON public.matches(scorer_id);

-- Match Participants & Games
CREATE INDEX idx_participants_match ON public.match_participants(match_id);
CREATE INDEX idx_games_match        ON public.match_games(match_id);

-- Score Events
CREATE INDEX idx_score_events_match   ON public.score_events(match_id, event_number);
CREATE INDEX idx_score_events_undone  ON public.score_events(undone_event_id) WHERE undone_event_id IS NOT NULL;
CREATE INDEX idx_score_events_created ON public.score_events(created_at);

-- Commentaries & Audit Logs
CREATE INDEX idx_commentaries_match_feed ON public.commentaries(match_id, created_at DESC);
CREATE INDEX idx_audit_logs_record       ON public.audit_logs(table_name, record_id);
CREATE INDEX idx_audit_logs_created      ON public.audit_logs(created_at DESC);

-- ==============================================================================
-- 5. ROW LEVEL SECURITY (RLS) ACTIVATION
-- ==============================================================================
-- RLS is enabled on all 14 application base tables.
-- Without explicit policies, PostgREST / Supabase client APIs are denied all
-- access by default. Granular access policies will be implemented in Milestone 3.3.
-- The public views (public_profiles, public_players) are NOT base tables and do
-- not have RLS; they inherit access control from the base tables via security_invoker.

ALTER TABLE public.profiles               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournaments            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_categories  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.players                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_players           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courts                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_participants     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_games            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.score_events           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commentaries           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs             ENABLE ROW LEVEL SECURITY;
