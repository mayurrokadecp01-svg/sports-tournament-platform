-- ==============================================================================
-- NV Sport / SmashPoint Platform - PostgreSQL Database Migration (Revised)
-- Milestone 3.2: Production Relational Schema for Tournament & Live Scoring
-- Target: Supabase PostgreSQL 16
-- ==============================================================================

-- Enable cryptographic extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==============================================================================
-- 1. UTILITY FUNCTIONS & BASE TRIGGERS
-- ==============================================================================

-- Function: Automatically maintain updated_at timestamps (safe search_path)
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
  v_email VARCHAR(255);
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
-- Email can be nullable to support phone-only authentication.
-- ------------------------------------------------------------------------------
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email VARCHAR(255) UNIQUE,
  full_name VARCHAR(255) NOT NULL,
  avatar_url TEXT,
  role VARCHAR(50) NOT NULL DEFAULT 'spectator'
    CHECK (role IN ('super_admin', 'tournament_admin', 'scorer', 'spectator')),
  phone VARCHAR(50),
  organization VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Trigger: Prevent users from self-elevating their roles
CREATE OR REPLACE FUNCTION public.prevent_role_self_elevation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF (OLD.role IS DISTINCT FROM NEW.role) THEN
    -- Verify the performing user is a verified super_admin in profiles table
    IF NOT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'super_admin'
    ) THEN
      RAISE EXCEPTION 'Unauthorized: Role elevation can only be performed by a Super Administrator.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_profiles_role
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_role_self_elevation();

-- ------------------------------------------------------------------------------
-- 2.2 tournaments
-- Master tournament entities.
-- ------------------------------------------------------------------------------
CREATE TABLE public.tournaments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(255) NOT NULL UNIQUE,
  description TEXT,
  sport VARCHAR(50) NOT NULL DEFAULT 'badminton',
  format VARCHAR(50) NOT NULL DEFAULT 'single_elimination'
    CHECK (format IN ('single_elimination', 'double_elimination', 'round_robin', 'group_stage_knockout')),
  status VARCHAR(50) NOT NULL DEFAULT 'upcoming'
    CHECK (status IN ('upcoming', 'ongoing', 'completed', 'cancelled')),
  banner_url TEXT,
  logo_url TEXT,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  venue VARCHAR(255) NOT NULL,
  city VARCHAR(100) NOT NULL,
  country VARCHAR(100) NOT NULL DEFAULT 'India',
  organizer VARCHAR(255) NOT NULL,
  organizer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  contact_email VARCHAR(255),
  contact_phone VARCHAR(50),
  total_courts INTEGER NOT NULL DEFAULT 1 CHECK (total_courts > 0),
  total_players INTEGER NOT NULL DEFAULT 0 CHECK (total_players >= 0),
  total_matches INTEGER NOT NULL DEFAULT 0 CHECK (total_matches >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_tournament_dates CHECK (end_date >= start_date)
);

CREATE TRIGGER set_tournaments_updated_at
  BEFORE UPDATE ON public.tournaments
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ------------------------------------------------------------------------------
-- 2.3 tournament_categories
-- Specific divisions/sub-brackets within a tournament.
-- Composite UNIQUE (tournament_id, id) enables foreign key relationship scoping.
-- ------------------------------------------------------------------------------
CREATE TABLE public.tournament_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  category VARCHAR(50) NOT NULL
    CHECK (category IN (
      'mens_singles', 'womens_singles', 'mens_doubles', 'womens_doubles',
      'mixed_doubles', 'boys_singles_u19', 'girls_singles_u19', 'open'
    )),
  max_participants INTEGER NOT NULL DEFAULT 32 CHECK (max_participants > 0),
  entry_fee NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (entry_fee >= 0),
  prize_pool VARCHAR(100),
  status VARCHAR(50) NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'closed', 'in_progress', 'completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_tournament_category_id UNIQUE (tournament_id, id)
);

CREATE TRIGGER set_tournament_categories_updated_at
  BEFORE UPDATE ON public.tournament_categories
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ------------------------------------------------------------------------------
-- 2.4 players
-- Athlete registry with official identifiers (e.g., BWF ID).
-- ------------------------------------------------------------------------------
CREATE TABLE public.players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(255) NOT NULL,
  avatar_url TEXT,
  gender VARCHAR(20) NOT NULL CHECK (gender IN ('male', 'female', 'other')),
  date_of_birth DATE, -- Protected PII
  email VARCHAR(255), -- Protected PII
  phone VARCHAR(50),  -- Protected PII
  city VARCHAR(100) NOT NULL,
  country VARCHAR(100) NOT NULL DEFAULT 'India',
  player_identifier VARCHAR(100) NOT NULL UNIQUE,
  ranking INTEGER CHECK (ranking > 0),
  seed INTEGER CHECK (seed > 0),
  status VARCHAR(50) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'injured', 'suspended', 'inactive')),
  club VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER set_players_updated_at
  BEFORE UPDATE ON public.players
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ------------------------------------------------------------------------------
-- 2.5 teams
-- Doubles pairs or team rosters.
-- ------------------------------------------------------------------------------
CREATE TABLE public.teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  tournament_id UUID REFERENCES public.tournaments(id) ON DELETE CASCADE,
  category VARCHAR(50) NOT NULL,
  seed INTEGER CHECK (seed > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_tournament_team_id UNIQUE (tournament_id, id)
);

CREATE TRIGGER set_teams_updated_at
  BEFORE UPDATE ON public.teams
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ------------------------------------------------------------------------------
-- 2.6 team_players
-- Junction mapping individual athletes into doubles partnerships.
-- ------------------------------------------------------------------------------
CREATE TABLE public.team_players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_team_player UNIQUE (team_id, player_id)
);

-- ------------------------------------------------------------------------------
-- 2.7 tournament_registrations
-- Formal registration records of players/teams into specific tournament divisions.
-- Composite FK guarantees category belongs to the specified tournament.
-- Partial unique indexes allow re-registration after withdrawal or rejection.
-- ------------------------------------------------------------------------------
CREATE TABLE public.tournament_registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL,
  category_id UUID NOT NULL,
  player_id UUID REFERENCES public.players(id) ON DELETE CASCADE,
  team_id UUID REFERENCES public.teams(id) ON DELETE CASCADE,
  registration_type VARCHAR(20) NOT NULL CHECK (registration_type IN ('singles', 'doubles')),
  status VARCHAR(30) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'withdrawn', 'waitlist')),
  seed INTEGER CHECK (seed > 0),
  entry_fee_paid BOOLEAN NOT NULL DEFAULT FALSE,
  payment_reference VARCHAR(100),
  registered_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Composite FK: Enforces category belongs to the specified tournament
  CONSTRAINT fk_registration_tournament_category
    FOREIGN KEY (tournament_id, category_id)
    REFERENCES public.tournament_categories(tournament_id, id)
    ON DELETE CASCADE,
  -- Participant structure validation
  CONSTRAINT chk_registration_participant CHECK (
    (registration_type = 'singles' AND player_id IS NOT NULL AND team_id IS NULL) OR
    (registration_type = 'doubles' AND team_id IS NOT NULL AND player_id IS NULL)
  )
);

CREATE TRIGGER set_tournament_registrations_updated_at
  BEFORE UPDATE ON public.tournament_registrations
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Partial unique indexes: Allow re-registration after rejection or withdrawal
CREATE UNIQUE INDEX uq_active_player_category_registration
  ON public.tournament_registrations (category_id, player_id)
  WHERE player_id IS NOT NULL AND status NOT IN ('rejected', 'withdrawn');

CREATE UNIQUE INDEX uq_active_team_category_registration
  ON public.tournament_registrations (category_id, team_id)
  WHERE team_id IS NOT NULL AND status NOT IN ('rejected', 'withdrawn');

-- ------------------------------------------------------------------------------
-- 2.8 courts
-- Physical court stations within a tournament venue.
-- Composite UNIQUE (tournament_id, id) enables match court relationship scoping.
-- ------------------------------------------------------------------------------
CREATE TABLE public.courts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  court_number INTEGER NOT NULL CHECK (court_number > 0),
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  current_match_id UUID, -- Forward reference to matches table; constraint added below
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_tournament_court_number UNIQUE (tournament_id, court_number),
  CONSTRAINT uq_tournament_court_id UNIQUE (tournament_id, id)
);

CREATE TRIGGER set_courts_updated_at
  BEFORE UPDATE ON public.courts
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ------------------------------------------------------------------------------
-- 2.9 matches
-- Fixtures, schedules, and live state summaries.
-- Authoritative side of the court allocation relationship.
-- ------------------------------------------------------------------------------
CREATE TABLE public.matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL,
  category_id UUID,
  category VARCHAR(50) NOT NULL,
  match_type VARCHAR(20) NOT NULL DEFAULT 'singles'
    CHECK (match_type IN ('singles', 'doubles')),
  round_name VARCHAR(100) NOT NULL,
  match_number INTEGER NOT NULL CHECK (match_number > 0),
  court_id UUID,
  scheduled_time TIMESTAMPTZ NOT NULL,
  start_time TIMESTAMPTZ,
  end_time TIMESTAMPTZ,
  status VARCHAR(50) NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'ready', 'live', 'paused', 'completed', 'cancelled')),
  scorer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  scorer_name VARCHAR(255),
  current_game INTEGER NOT NULL DEFAULT 1 CHECK (current_game BETWEEN 1 AND 3),
  winner_side VARCHAR(5) CHECK (winner_side IN ('A', 'B')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Composite FK: Enforces category belongs to the specified tournament
  CONSTRAINT fk_matches_tournament_category
    FOREIGN KEY (tournament_id, category_id)
    REFERENCES public.tournament_categories(tournament_id, id)
    ON DELETE SET NULL,
  -- Composite FK: Enforces court belongs to the specified tournament
  CONSTRAINT fk_matches_tournament_court
    FOREIGN KEY (tournament_id, court_id)
    REFERENCES public.courts(tournament_id, id)
    ON DELETE SET NULL,
  CONSTRAINT chk_match_times CHECK (end_time IS NULL OR start_time IS NULL OR end_time >= start_time)
);

CREATE TRIGGER set_matches_updated_at
  BEFORE UPDATE ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Safe circular reference: courts.current_match_id -> matches.id (Explicitly DEFERRABLE)
ALTER TABLE public.courts
  ADD CONSTRAINT fk_courts_current_match
  FOREIGN KEY (current_match_id)
  REFERENCES public.matches(id)
  ON DELETE SET NULL
  DEFERRABLE INITIALLY DEFERRED;

-- Constraint: Prevent multiple LIVE matches from occupying the same court simultaneously
CREATE UNIQUE INDEX uq_single_active_match_per_court
  ON public.matches (court_id)
  WHERE status = 'live';

-- Constraint: Prevent one match from being registered as the current match on multiple courts
CREATE UNIQUE INDEX uq_single_court_per_current_match
  ON public.courts (current_match_id)
  WHERE current_match_id IS NOT NULL;

-- Trigger: Automatically synchronize courts.current_match_id with authoritative matches table
CREATE OR REPLACE FUNCTION public.sync_court_match_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  -- When match transitions to 'live' on a court, set current_match_id on that court
  IF NEW.status = 'live' AND NEW.court_id IS NOT NULL THEN
    UPDATE public.courts
    SET current_match_id = NEW.id
    WHERE id = NEW.court_id;
  END IF;

  -- When match was 'live' and leaves live status (completed, paused, cancelled), clear station
  IF OLD.status = 'live' AND NEW.status <> 'live' THEN
    UPDATE public.courts
    SET current_match_id = NULL
    WHERE current_match_id = OLD.id;
  END IF;

  -- If court changes while live
  IF OLD.status = 'live' AND NEW.status = 'live' AND OLD.court_id IS DISTINCT FROM NEW.court_id THEN
    IF OLD.court_id IS NOT NULL THEN
      UPDATE public.courts SET current_match_id = NULL WHERE id = OLD.court_id;
    END IF;
    IF NEW.court_id IS NOT NULL THEN
      UPDATE public.courts SET current_match_id = NEW.id WHERE id = NEW.court_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_sync_court_match_status
  AFTER UPDATE OF status, court_id ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.sync_court_match_status();

-- ------------------------------------------------------------------------------
-- 2.10 match_participants
-- Side A and Side B competitor rosters for each match.
-- Validates singles vs doubles structure declaratively and team membership via trigger.
-- ------------------------------------------------------------------------------
CREATE TABLE public.match_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  side VARCHAR(5) NOT NULL CHECK (side IN ('A', 'B')),
  name VARCHAR(255) NOT NULL,
  is_team BOOLEAN NOT NULL DEFAULT FALSE,
  player_1_id UUID NOT NULL REFERENCES public.players(id) ON DELETE RESTRICT,
  player_2_id UUID REFERENCES public.players(id) ON DELETE RESTRICT, -- For doubles
  team_id UUID REFERENCES public.teams(id) ON DELETE SET NULL,
  seed INTEGER CHECK (seed > 0),
  country VARCHAR(100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_match_side UNIQUE (match_id, side),
  -- Declarative validation: singles has 1 player; doubles has 2 distinct players and a team reference
  CONSTRAINT chk_participant_structure CHECK (
    (is_team = FALSE AND player_2_id IS NULL AND team_id IS NULL) OR
    (is_team = TRUE AND player_2_id IS NOT NULL AND team_id IS NOT NULL AND player_1_id <> player_2_id)
  )
);

-- Trigger: Enforce that doubles team membership matches player_1_id and player_2_id
CREATE OR REPLACE FUNCTION public.validate_match_participant_team()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.is_team THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.team_players
      WHERE team_id = NEW.team_id AND player_id = NEW.player_1_id
    ) OR NOT EXISTS (
      SELECT 1 FROM public.team_players
      WHERE team_id = NEW.team_id AND player_id = NEW.player_2_id
    ) THEN
      RAISE EXCEPTION 'Team Membership Error: Both player 1 and player 2 must belong to team %.', NEW.team_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_match_participant_team
  BEFORE INSERT OR UPDATE ON public.match_participants
  FOR EACH ROW EXECUTE FUNCTION public.validate_match_participant_team();

-- ------------------------------------------------------------------------------
-- 2.11 match_games
-- Game-by-game scores for each fixture (Games 1, 2, and 3).
-- ------------------------------------------------------------------------------
CREATE TABLE public.match_games (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  game_number INTEGER NOT NULL CHECK (game_number BETWEEN 1 AND 3),
  side_a_score INTEGER NOT NULL DEFAULT 0 CHECK (side_a_score >= 0 AND side_a_score <= 30),
  side_b_score INTEGER NOT NULL DEFAULT 0 CHECK (side_b_score >= 0 AND side_b_score <= 30),
  winner_side VARCHAR(5) CHECK (winner_side IN ('A', 'B')),
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_match_game_number UNIQUE (match_id, game_number)
);

CREATE TRIGGER set_match_games_updated_at
  BEFORE UPDATE ON public.match_games
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ------------------------------------------------------------------------------
-- 2.12 score_events
-- Append-only scoring event log supporting idempotency, auditability, and undo.
-- Undo is represented as an explicit point_undone event referencing the undone event.
-- ------------------------------------------------------------------------------
CREATE TABLE public.score_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  event_number INTEGER NOT NULL CHECK (event_number > 0),
  game_number INTEGER NOT NULL CHECK (game_number BETWEEN 1 AND 3),
  type VARCHAR(50) NOT NULL CHECK (type IN (
    'point_awarded', 'point_undone', 'game_completed', 'match_completed',
    'match_paused', 'match_resumed', 'court_side_swapped', 'service_fault',
    'warning_card', 'timeout'
  )),
  awarded_to VARCHAR(5) CHECK (awarded_to IN ('A', 'B')),
  side_a_score INTEGER NOT NULL CHECK (side_a_score >= 0 AND side_a_score <= 30),
  side_b_score INTEGER NOT NULL CHECK (side_b_score >= 0 AND side_b_score <= 30),
  server_side VARCHAR(5) NOT NULL CHECK (server_side IN ('A', 'B')),
  server_court VARCHAR(10) NOT NULL DEFAULT 'right' CHECK (server_court IN ('right', 'left')),
  description TEXT NOT NULL,
  is_undoable BOOLEAN NOT NULL DEFAULT TRUE,
  -- Explicit undo reference: point_undone points to the original point_awarded event
  undone_event_id UUID REFERENCES public.score_events(id) ON DELETE RESTRICT,
  idempotency_key VARCHAR(100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT uq_match_event_number UNIQUE (match_id, event_number),
  CONSTRAINT chk_undo_event_reference CHECK (
    (type = 'point_undone' AND undone_event_id IS NOT NULL) OR
    (type <> 'point_undone')
  )
);

-- Ensure a point event can only be undone once
CREATE UNIQUE INDEX uq_single_undo_per_point
  ON public.score_events (undone_event_id)
  WHERE undone_event_id IS NOT NULL;

-- Unique idempotency key constraint per match to guard against network retry duplicates
CREATE UNIQUE INDEX uq_match_idempotency_key
  ON public.score_events (match_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- Trigger: Strictly enforce append-only immutability on score_events
CREATE OR REPLACE FUNCTION public.prevent_score_event_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'Score events are append-only. Modification and deletion are strictly prohibited. Record a point_undone event instead.';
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
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  game_number INTEGER NOT NULL CHECK (game_number BETWEEN 1 AND 3),
  score_snapshot VARCHAR(50) NOT NULL,
  text TEXT NOT NULL,
  type VARCHAR(50) NOT NULL DEFAULT 'auto'
    CHECK (type IN ('auto', 'manual', 'highlight', 'milestone')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);

-- ------------------------------------------------------------------------------
-- 2.14 audit_logs
-- Immutable administrative and security audit trail.
-- ------------------------------------------------------------------------------
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  table_name VARCHAR(100) NOT NULL,
  record_id UUID NOT NULL,
  action VARCHAR(20) NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')),
  old_data JSONB,
  new_data JSONB,
  performed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ip_address INET,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Trigger: Enforce absolute immutability on audit_logs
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

-- Database-triggered audit logging function for protected administrative tables
CREATE OR REPLACE FUNCTION public.log_table_audit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_old_data JSONB := NULL;
  v_new_data JSONB := NULL;
  v_record_id UUID;
  v_performed_by UUID := auth.uid();
  v_ip_address INET;
BEGIN
  IF (TG_OP = 'DELETE') THEN
    v_record_id := OLD.id;
    v_old_data := to_jsonb(OLD);
  ELSIF (TG_OP = 'UPDATE') THEN
    v_record_id := NEW.id;
    v_old_data := to_jsonb(OLD);
    v_new_data := to_jsonb(NEW);
  ELSIF (TG_OP = 'INSERT') THEN
    v_record_id := NEW.id;
    v_new_data := to_jsonb(NEW);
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
    ip_address
  )
  VALUES (
    TG_TABLE_NAME,
    v_record_id,
    TG_OP,
    v_old_data,
    v_new_data,
    v_performed_by,
    v_ip_address
  );

  RETURN NULL;
END;
$$;

-- Attach automatic audit triggers to critical operational tables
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
-- 3. RESTRICTED PUBLIC VIEWS (PRIVACY PROTECTION)
-- ==============================================================================

-- 3.1 public_profiles
-- Exposes safe identity information. Strips email, phone, and internal identifiers.
CREATE OR REPLACE VIEW public.public_profiles AS
  SELECT
    id,
    full_name,
    avatar_url,
    role,
    organization,
    created_at
  FROM public.profiles;

-- 3.2 public_players
-- Exposes athlete sporting records. Strips private contact info (email, phone, DOB).
CREATE OR REPLACE VIEW public.public_players AS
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

-- ==============================================================================
-- 4. PERFORMANCE & CONCURRENCY INDEXES
-- ==============================================================================

-- Tournaments
CREATE INDEX idx_tournaments_status ON public.tournaments(status);
CREATE INDEX idx_tournaments_dates ON public.tournaments(start_date, end_date);
CREATE INDEX idx_tournaments_organizer ON public.tournaments(organizer_id);

-- Tournament Categories & Registrations
CREATE INDEX idx_categories_tournament ON public.tournament_categories(tournament_id);
CREATE INDEX idx_registrations_tournament ON public.tournament_registrations(tournament_id);
CREATE INDEX idx_registrations_category ON public.tournament_registrations(category_id);
CREATE INDEX idx_registrations_player ON public.tournament_registrations(player_id);
CREATE INDEX idx_registrations_status ON public.tournament_registrations(status);

-- Players & Teams
CREATE INDEX idx_players_identifier ON public.players(player_identifier);
CREATE INDEX idx_players_gender ON public.players(gender);
CREATE INDEX idx_team_players_team ON public.team_players(team_id);
CREATE INDEX idx_team_players_player ON public.team_players(player_id);

-- Courts & Matches
CREATE INDEX idx_courts_tournament ON public.courts(tournament_id);
CREATE INDEX idx_matches_tournament ON public.matches(tournament_id);
CREATE INDEX idx_matches_status ON public.matches(status);
CREATE INDEX idx_matches_court ON public.matches(court_id);
CREATE INDEX idx_matches_scheduled ON public.matches(scheduled_time);
CREATE INDEX idx_matches_scorer ON public.matches(scorer_id);

-- Match Participants & Games
CREATE INDEX idx_participants_match ON public.match_participants(match_id);
CREATE INDEX idx_games_match ON public.match_games(match_id);

-- Score Events
CREATE INDEX idx_score_events_match ON public.score_events(match_id, event_number);
CREATE INDEX idx_score_events_undone ON public.score_events(undone_event_id) WHERE undone_event_id IS NOT NULL;
CREATE INDEX idx_score_events_created ON public.score_events(created_at);

-- Commentaries & Audit Logs
CREATE INDEX idx_commentaries_match_feed ON public.commentaries(match_id, created_at DESC);
CREATE INDEX idx_audit_logs_record ON public.audit_logs(table_name, record_id);
CREATE INDEX idx_audit_logs_created ON public.audit_logs(created_at DESC);

-- ==============================================================================
-- 5. ROW LEVEL SECURITY (RLS) ACTIVATION
-- ==============================================================================

-- Enable RLS across all 14 base application tables
-- Note: Without explicit policies, RLS denies all access by default via PostgREST/client API.
-- Granular access policies will be implemented and deployed in Milestone 3.3.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournaments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.score_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commentaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
