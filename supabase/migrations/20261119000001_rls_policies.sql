-- ==============================================================================
-- NV Sport / SmashPoint Platform - Milestone 3.3
-- Row Level Security (RLS) Policies
-- Target: Supabase PostgreSQL 16
--
-- Roles:
--   • super_admin: full authorized application management.
--   • tournament_admin: manage only tournaments they own (organizer_id = auth.uid()).
--   • scorer: update scoring data only for matches assigned to them (scorer_id = auth.uid()).
--   • spectator / anon: read-only access to PUBLISHED sporting data only.
--
-- Visibility model (Milestone 3.3 security audit remediation, F-01/F-02):
--   Private tournaments (is_public = false) are visible ONLY to their organizer,
--   Super Admins, and scorers with at least one assigned match in the tournament.
--   Spectators (anonymous and authenticated) see published data only. Player PII
--   (email, phone, date_of_birth) is never granted on the players base table;
--   tournament admins and Super Admins read it through admin_player_contacts,
--   whose row visibility is computed from owned-tournament associations.
-- ==============================================================================

-- Publication is opt-in. The initial schema has no visibility field, so keep
-- existing and newly created tournaments private until an administrator publishes.
ALTER TABLE public.tournaments
  ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT FALSE;

-- ==============================================================================
-- 1. SECURITY DEFINER HELPER FUNCTIONS (PREVENTS RLS RECURSION)
-- ==============================================================================

-- Check if current authenticated user has role = 'super_admin'
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT role = 'super_admin'
     FROM public.profiles
     WHERE id = auth.uid()
       AND auth.role() = 'authenticated'),
    false
  );
$$;

-- Check if current authenticated user has role = 'tournament_admin'
CREATE OR REPLACE FUNCTION public.is_tournament_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT role = 'tournament_admin'
     FROM public.profiles
     WHERE id = auth.uid()
       AND auth.role() = 'authenticated'),
    false
  );
$$;

-- Check if current authenticated user has role = 'scorer'
CREATE OR REPLACE FUNCTION public.is_scorer()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT role = 'scorer'
     FROM public.profiles
     WHERE id = auth.uid()
       AND auth.role() = 'authenticated'),
    false
  );
$$;

-- Check if current user has one of the supplied application roles.
CREATE OR REPLACE FUNCTION public.has_app_role(p_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE id = auth.uid()
        AND auth.role() = 'authenticated'
        AND role = ANY (p_roles)
    ),
    false
  );
$$;

-- Check if current user is organizer of the specified tournament
CREATE OR REPLACE FUNCTION public.is_tournament_organizer(p_tournament_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT organizer_id = auth.uid()
     FROM public.tournaments
     WHERE id = p_tournament_id)
    AND public.is_tournament_admin(),
    false
  );
$$;

-- Resolve tournament publication without recursively invoking its SELECT policy.
CREATE OR REPLACE FUNCTION public.is_tournament_public(p_tournament_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT is_public FROM public.tournaments WHERE id = p_tournament_id),
    false
  );
$$;

-- Check if current user is the assigned scorer of the specified match
CREATE OR REPLACE FUNCTION public.is_match_scorer(p_match_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT scorer_id = auth.uid()
     FROM public.matches
     WHERE id = p_match_id)
    AND public.is_scorer(),
    false
  );
$$;

-- Check if current user is organizer of the tournament hosting the specified match
CREATE OR REPLACE FUNCTION public.is_match_tournament_organizer(p_match_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT t.organizer_id = auth.uid()
     FROM public.matches m
     JOIN public.tournaments t ON m.tournament_id = t.id
     WHERE m.id = p_match_id)
    AND public.is_tournament_admin(),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.is_match_tournament_public(p_match_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT public.is_tournament_public(m.tournament_id)
     FROM public.matches m
     WHERE m.id = p_match_id),
    false
  );
$$;

-- Full tournament visibility decision (F-02: private-tournament isolation):
--   TRUE when the tournament is published, or the caller is a Super Admin, the
--   tournament's organizer, or a scorer with at least one assigned match in it.
--   Spectators (anonymous or authenticated) therefore see published data only.
CREATE OR REPLACE FUNCTION public.is_tournament_visible(p_tournament_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
           (SELECT is_public FROM public.tournaments WHERE id = p_tournament_id),
           false
         )
      OR public.is_super_admin()
      OR public.is_tournament_organizer(p_tournament_id)
      OR (
        public.is_scorer()
        AND EXISTS (
          SELECT 1
          FROM public.matches m
          WHERE m.tournament_id = p_tournament_id
            AND m.scorer_id = auth.uid()
        )
      );
$$;

-- Match-keyed equivalent of is_tournament_visible; the direct is_match_scorer
-- branch keeps a scorer's own fixture readable even before the tournament-level
-- scorer association is evaluated.
CREATE OR REPLACE FUNCTION public.is_match_tournament_visible(p_match_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
           (SELECT public.is_tournament_visible(m.tournament_id)
            FROM public.matches m
            WHERE m.id = p_match_id),
           false
         )
      OR public.is_match_scorer(p_match_id);
$$;

-- Player rows are global, so tournament administrators may manage a player only
-- when the player is associated with their tournaments and no other administrator's.
CREATE OR REPLACE FUNCTION public.is_player_in_admin_tournaments(p_player_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.is_tournament_admin()
    AND (
      EXISTS (
        SELECT 1
        FROM public.tournament_registrations r
        JOIN public.tournaments t ON t.id = r.tournament_id
        WHERE r.player_id = p_player_id
          AND t.organizer_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1
        FROM public.team_players tp
        JOIN public.teams tm ON tm.id = tp.team_id
        JOIN public.tournaments t ON t.id = tm.tournament_id
        WHERE tp.player_id = p_player_id
          AND t.organizer_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1
        FROM public.match_participants mp
        JOIN public.matches m ON m.id = mp.match_id
        JOIN public.tournaments t ON t.id = m.tournament_id
        WHERE p_player_id IN (mp.player_1_id, mp.player_2_id)
          AND t.organizer_id = auth.uid()
      )
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.tournament_registrations r
      JOIN public.tournaments t ON t.id = r.tournament_id
      WHERE r.player_id = p_player_id
        AND t.organizer_id IS DISTINCT FROM auth.uid()
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.team_players tp
      JOIN public.teams tm ON tm.id = tp.team_id
      JOIN public.tournaments t ON t.id = tm.tournament_id
      WHERE tp.player_id = p_player_id
        AND t.organizer_id IS DISTINCT FROM auth.uid()
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.match_participants mp
      JOIN public.matches m ON m.id = mp.match_id
      JOIN public.tournaments t ON t.id = m.tournament_id
      WHERE p_player_id IN (mp.player_1_id, mp.player_2_id)
        AND t.organizer_id IS DISTINCT FROM auth.uid()
    );
$$;

-- Read visibility of a player record for tournament administrators (F-01):
-- any association with an administrator-owned tournament grants READ access,
-- including players shared across organizers. WRITE access remains governed by
-- is_player_in_admin_tournaments(), which additionally excludes shared players.
CREATE OR REPLACE FUNCTION public.is_player_visible_to_admin(p_player_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.is_tournament_admin()
    AND (
      EXISTS (
        SELECT 1
        FROM public.tournament_registrations r
        JOIN public.tournaments t ON t.id = r.tournament_id
        WHERE r.player_id = p_player_id
          AND t.organizer_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1
        FROM public.team_players tp
        JOIN public.teams tm ON tm.id = tp.team_id
        JOIN public.tournaments t ON t.id = tm.tournament_id
        WHERE tp.player_id = p_player_id
          AND t.organizer_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1
        FROM public.match_participants mp
        JOIN public.matches m ON m.id = mp.match_id
        JOIN public.tournaments t ON t.id = m.tournament_id
        WHERE p_player_id IN (mp.player_1_id, mp.player_2_id)
          AND t.organizer_id = auth.uid()
      )
    );
$$;

-- Read visibility of a player record for scorers (F-01): players who are
-- participants of a match assigned to the caller. Non-PII columns only — the
-- PII columns are not granted on the base table at all.
CREATE OR REPLACE FUNCTION public.is_player_visible_to_scorer(p_player_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.is_scorer()
    AND EXISTS (
      SELECT 1
      FROM public.match_participants mp
      JOIN public.matches m ON m.id = mp.match_id
      WHERE m.scorer_id = auth.uid()
        AND p_player_id IN (mp.player_1_id, mp.player_2_id)
    );
$$;

-- True when the player is actively registered in a tournament NOT organized by
-- p_organizer. SECURITY DEFINER is REQUIRED here: an inline NOT EXISTS inside a
-- WITH CHECK policy would run under the caller's RLS, making the foreign
-- registration invisible to the very actor we must check against (F-03), so the
-- anti-join would always pass. The definer context sees all rows.
-- SECURITY HARDENING: this helper is the only place registration relationships
-- are resolved outside RLS, so execution is restricted to authenticated
-- administrators operating on their OWN organizer id:
--   • caller database role must be 'authenticated' (auth.role() claim check);
--   • caller must hold a tournament-administrator application role
--     (is_super_admin() or is_tournament_admin());
--   • p_organizer must equal auth.uid() — an admin can never probe another
--     organizer's registration relationships by passing a foreign id.
-- Any other caller gets an authorization exception before any registration row
-- is read. EXECUTE is revoked from PUBLIC/anon and granted to authenticated
-- only; the RLS policies that invoke it always qualify (admin or Super Admin,
-- p_organizer = auth.uid()), so policy evaluation is unaffected.
CREATE OR REPLACE FUNCTION public.has_foreign_active_registration(
  p_player_id UUID,
  p_organizer UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'authenticated'
     OR NOT (public.is_super_admin() OR public.is_tournament_admin())
     OR p_organizer IS NULL
     OR p_organizer IS DISTINCT FROM auth.uid()
  THEN
    RAISE EXCEPTION
      'Unauthorized: has_foreign_active_registration may only be called by an authenticated tournament administrator with p_organizer = auth.uid().';
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.tournament_registrations r
    JOIN public.tournaments ft ON ft.id = r.tournament_id
    WHERE r.player_id = p_player_id
      AND r.status NOT IN ('rejected', 'withdrawn')
      AND ft.organizer_id IS DISTINCT FROM p_organizer
  );
END;
$$;

-- Scorers may update match state only while assigned, and cannot reassign or
-- rewrite the immutable bracket identity of that match.
CREATE OR REPLACE FUNCTION public.prevent_scorer_match_reassignment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF public.is_scorer() THEN
    IF OLD.scorer_id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'Scorers may update only their assigned matches.';
    END IF;

    IF OLD.tournament_id IS DISTINCT FROM NEW.tournament_id
       OR OLD.id IS DISTINCT FROM NEW.id
       OR OLD.category_id IS DISTINCT FROM NEW.category_id
       OR OLD.match_type IS DISTINCT FROM NEW.match_type
       OR OLD.category IS DISTINCT FROM NEW.category
       OR OLD.round_name IS DISTINCT FROM NEW.round_name
       OR OLD.match_number IS DISTINCT FROM NEW.match_number
       OR OLD.court_id IS DISTINCT FROM NEW.court_id
       OR OLD.scheduled_time IS DISTINCT FROM NEW.scheduled_time
       OR OLD.scorer_id IS DISTINCT FROM NEW.scorer_id
       OR OLD.scorer_name IS DISTINCT FROM NEW.scorer_name
       OR OLD.created_at IS DISTINCT FROM NEW.created_at
    THEN
      RAISE EXCEPTION 'Scorers may update only match status, start/end time, current game, and winner.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_prevent_scorer_match_reassignment
  BEFORE UPDATE ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.prevent_scorer_match_reassignment();

-- ==============================================================================
-- 2. PROFILES POLICIES
-- ==============================================================================

-- Public profile fields are served through public.public_profiles. Base-row access
-- is limited to the owner and Super Admin; anon has no base-table SELECT privilege.
CREATE POLICY "profiles_select_policy"
  ON public.profiles FOR SELECT
  USING (id = auth.uid() OR public.is_super_admin());

-- Signup profiles are created by the trusted auth trigger; clients cannot insert them.
CREATE POLICY "profiles_insert_policy"
  ON public.profiles FOR INSERT
  WITH CHECK (public.is_super_admin());

-- Tournament Admins and Scorers may update their own profile; Super Admins can
-- update any profile (F-11: scorers are non-spectator operators).
-- Role modification is protected separately by prevent_role_self_elevation trigger.
CREATE POLICY "profiles_update_policy"
  ON public.profiles FOR UPDATE
  USING (
    (id = auth.uid() AND public.has_app_role(ARRAY['tournament_admin', 'scorer'])) OR
    public.is_super_admin()
  )
  WITH CHECK (
    (id = auth.uid() AND public.has_app_role(ARRAY['tournament_admin', 'scorer'])) OR
    public.is_super_admin()
  );

-- DELETE: Super Admins only
CREATE POLICY "profiles_delete_policy"
  ON public.profiles FOR DELETE
  USING (public.is_super_admin());


-- ==============================================================================
-- 3. TOURNAMENTS POLICIES
-- ==============================================================================

-- SELECT: spectators (anon and authenticated) see only published tournaments;
-- the organizer, Super Admins, and assigned scorers also see private ones (F-02).
CREATE POLICY "tournaments_select_policy"
  ON public.tournaments FOR SELECT
  USING (public.is_tournament_visible(id));

-- INSERT: Super Admin or verified Tournament Admin (setting themselves as organizer)
CREATE POLICY "tournaments_insert_policy"
  ON public.tournaments FOR INSERT
  WITH CHECK (
    public.is_super_admin() OR (
      public.is_tournament_admin() AND organizer_id = auth.uid()
    )
  );

-- UPDATE: Super Admin or Tournament Organizer. The ownership predicates use the
-- row's own columns rather than is_tournament_organizer(id): a SECURITY DEFINER
-- helper that re-reads the target table inside WITH CHECK observes the PRE-update
-- row within the same statement, which let an organizer transfer ownership to an
-- arbitrary user (F-13). USING evaluates the old row; WITH CHECK the new row.
CREATE POLICY "tournaments_update_policy"
  ON public.tournaments FOR UPDATE
  USING (
    public.is_super_admin() OR
    (public.is_tournament_admin() AND organizer_id = auth.uid())
  )
  WITH CHECK (
    public.is_super_admin() OR
    (public.is_tournament_admin() AND organizer_id = auth.uid())
  );

-- DELETE: Super Admin or Tournament Organizer
CREATE POLICY "tournaments_delete_policy"
  ON public.tournaments FOR DELETE
  USING (
    public.is_super_admin() OR public.is_tournament_organizer(id)
  );


-- ==============================================================================
-- 4. TOURNAMENT CATEGORIES POLICIES
-- ==============================================================================

-- SELECT: published categories for spectators; full visibility for operators (F-02)
CREATE POLICY "categories_select_policy"
  ON public.tournament_categories FOR SELECT
  USING (public.is_tournament_visible(tournament_id));

-- INSERT: Super Admin or Tournament Organizer
CREATE POLICY "categories_insert_policy"
  ON public.tournament_categories FOR INSERT
  WITH CHECK (
    public.is_super_admin() OR public.is_tournament_organizer(tournament_id)
  );

-- UPDATE: Super Admin or Tournament Organizer
CREATE POLICY "categories_update_policy"
  ON public.tournament_categories FOR UPDATE
  USING (
    public.is_super_admin() OR public.is_tournament_organizer(tournament_id)
  )
  WITH CHECK (
    public.is_super_admin() OR public.is_tournament_organizer(tournament_id)
  );

-- DELETE: Super Admin or Tournament Organizer
CREATE POLICY "categories_delete_policy"
  ON public.tournament_categories FOR DELETE
  USING (
    public.is_super_admin() OR public.is_tournament_organizer(tournament_id)
  );


-- ==============================================================================
-- 5. PLAYERS POLICIES
-- ==============================================================================

-- SELECT (F-01): players base rows are readable only by Super Admins (all rows),
-- tournament admins (players associated with their tournaments), and scorers
-- (participants of their assigned matches). Spectators have NO base-table rows;
-- they use public_players, which projects non-PII columns of published
-- tournaments only. PII columns are not granted on this table to any client role.
CREATE POLICY "players_select_policy"
  ON public.players FOR SELECT
  USING (
    public.is_super_admin()
    OR public.is_player_visible_to_admin(id)
    OR public.is_player_visible_to_scorer(id)
  );

-- INSERT: only Super Admin. A new global player has no tournament association yet.
CREATE POLICY "players_insert_policy"
  ON public.players FOR INSERT
  WITH CHECK (
    public.is_super_admin()
  );

-- UPDATE: Super Admins or Tournament Admins
CREATE POLICY "players_update_policy"
  ON public.players FOR UPDATE
  USING (
    public.is_super_admin() OR public.is_player_in_admin_tournaments(id)
  )
  WITH CHECK (
    public.is_super_admin() OR public.is_player_in_admin_tournaments(id)
  );

-- DELETE: Super Admins or the administrator of every tournament using the player.
CREATE POLICY "players_delete_policy"
  ON public.players FOR DELETE
  USING (
    public.is_super_admin() OR public.is_player_in_admin_tournaments(id)
  );


-- ==============================================================================
-- 6. TEAMS POLICIES
-- ==============================================================================

-- SELECT: published teams for spectators; full visibility for operators (F-02)
CREATE POLICY "teams_select_policy"
  ON public.teams FOR SELECT
  USING (public.is_tournament_visible(tournament_id));

-- INSERT: Super Admin or the administrator of the target tournament
CREATE POLICY "teams_insert_policy"
  ON public.teams FOR INSERT
  WITH CHECK (
    public.is_super_admin() OR public.is_tournament_organizer(tournament_id)
  );

-- UPDATE: Super Admin or Tournament Organizer
CREATE POLICY "teams_update_policy"
  ON public.teams FOR UPDATE
  USING (
    public.is_super_admin() OR public.is_tournament_organizer(tournament_id)
  )
  WITH CHECK (
    public.is_super_admin() OR public.is_tournament_organizer(tournament_id)
  );

-- DELETE: Super Admin or Tournament Organizer
CREATE POLICY "teams_delete_policy"
  ON public.teams FOR DELETE
  USING (
    public.is_super_admin() OR public.is_tournament_organizer(tournament_id)
  );


-- ==============================================================================
-- 7. TEAM PLAYERS POLICIES
-- ==============================================================================

-- SELECT: memberships of published teams for spectators; full visibility for
-- operators (F-02)
CREATE POLICY "team_players_select_policy"
  ON public.team_players FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.teams t
      WHERE t.id = team_players.team_id
        AND public.is_tournament_visible(t.tournament_id)
    )
  );

-- INSERT: Super Admin or the administrator of the target tournament. A player
-- actively registered in another organizer's tournament cannot be bound into
-- this team (F-03: cross-tenant player attachment). The foreign-registration
-- check is a SECURITY DEFINER helper: an inline NOT EXISTS would run under the
-- caller's RLS, where the foreign (private-tournament) registration row is
-- invisible and the anti-join would always pass.
CREATE POLICY "team_players_insert_policy"
  ON public.team_players FOR INSERT
  WITH CHECK (
    public.is_super_admin() OR (
      EXISTS (
        SELECT 1 FROM public.teams t
        WHERE t.id = team_players.team_id
          AND public.is_tournament_organizer(t.tournament_id)
      )
      AND NOT public.has_foreign_active_registration(
            team_players.player_id, auth.uid())
    )
  );

-- UPDATE: Super Admin or Tournament Organizer, with the same cross-tenant
-- binding protection when the membership row is re-pointed at another player.
CREATE POLICY "team_players_update_policy"
  ON public.team_players FOR UPDATE
  USING (
    public.is_super_admin() OR EXISTS (
      SELECT 1 FROM public.teams t
      WHERE t.id = team_players.team_id
        AND public.is_tournament_organizer(t.tournament_id)
    )
  )
  WITH CHECK (
    public.is_super_admin() OR (
      EXISTS (
        SELECT 1 FROM public.teams t
        WHERE t.id = team_players.team_id
          AND public.is_tournament_organizer(t.tournament_id)
      )
      AND NOT public.has_foreign_active_registration(
            team_players.player_id, auth.uid())
    )
  );

-- DELETE: Super Admin or Tournament Organizer
CREATE POLICY "team_players_delete_policy"
  ON public.team_players FOR DELETE
  USING (
    public.is_super_admin() OR EXISTS (
      SELECT 1 FROM public.teams t
      WHERE t.id = team_players.team_id
        AND public.is_tournament_organizer(t.tournament_id)
    )
  );


-- ==============================================================================
-- 8. TOURNAMENT REGISTRATIONS POLICIES
-- ==============================================================================

-- SELECT: registrations of published tournaments for spectators; entry fees,
-- payment references and notes of private tournaments stay hidden from them (F-02)
CREATE POLICY "registrations_select_policy"
  ON public.tournament_registrations FOR SELECT
  USING (public.is_tournament_visible(tournament_id));

-- INSERT: Super Admin or administrator of the target tournament.
-- Spectators are read-only; self-registration is outside this milestone's write policy.
CREATE POLICY "registrations_insert_policy"
  ON public.tournament_registrations FOR INSERT
  WITH CHECK (
    public.is_super_admin() OR
    public.is_tournament_organizer(tournament_id)
  );

-- UPDATE: Tournament Organizer or Super Admin
CREATE POLICY "registrations_update_policy"
  ON public.tournament_registrations FOR UPDATE
  USING (
    public.is_super_admin() OR
    public.is_tournament_organizer(tournament_id)
  )
  WITH CHECK (
    public.is_super_admin() OR
    public.is_tournament_organizer(tournament_id)
  );

-- DELETE: Super Admin or Tournament Organizer
CREATE POLICY "registrations_delete_policy"
  ON public.tournament_registrations FOR DELETE
  USING (
    public.is_super_admin() OR public.is_tournament_organizer(tournament_id)
  );


-- ==============================================================================
-- 9. COURTS POLICIES
-- ==============================================================================

-- SELECT: courts of published tournaments for spectators (F-02)
CREATE POLICY "courts_select_policy"
  ON public.courts FOR SELECT
  USING (public.is_tournament_visible(tournament_id));

-- INSERT: Super Admin or Tournament Organizer
CREATE POLICY "courts_insert_policy"
  ON public.courts FOR INSERT
  WITH CHECK (
    public.is_super_admin() OR public.is_tournament_organizer(tournament_id)
  );

-- UPDATE: Super Admin or Tournament Organizer. Scorers do not directly update courts.
CREATE POLICY "courts_update_policy"
  ON public.courts FOR UPDATE
  USING (
    public.is_super_admin() OR
    public.is_tournament_organizer(tournament_id)
  )
  WITH CHECK (
    public.is_super_admin() OR
    public.is_tournament_organizer(tournament_id)
  );

-- DELETE: Super Admin or Tournament Organizer
CREATE POLICY "courts_delete_policy"
  ON public.courts FOR DELETE
  USING (
    public.is_super_admin() OR public.is_tournament_organizer(tournament_id)
  );


-- ==============================================================================
-- 10. MATCHES POLICIES
-- ==============================================================================

-- SELECT: fixtures of published tournaments for spectators; private fixtures
-- visible to their organizer, Super Admins, and assigned scorers (F-02)
CREATE POLICY "matches_select_policy"
  ON public.matches FOR SELECT
  USING (public.is_match_tournament_visible(id));

-- INSERT: Super Admin or Tournament Organizer
CREATE POLICY "matches_insert_policy"
  ON public.matches FOR INSERT
  WITH CHECK (
    public.is_super_admin() OR public.is_tournament_organizer(tournament_id)
  );

-- UPDATE: Super Admin, Tournament Organizer, or assigned Scorer. The scorer
-- branch compares the row's own columns (old row in USING, new row in WITH
-- CHECK) instead of is_match_scorer(id), which would re-read the target table
-- inside the statement and observe pre-update values (same pattern as F-13).
CREATE POLICY "matches_update_policy"
  ON public.matches FOR UPDATE
  USING (
    public.is_super_admin() OR
    public.is_tournament_organizer(tournament_id) OR
    (public.is_scorer() AND scorer_id = auth.uid())
  )
  WITH CHECK (
    public.is_super_admin() OR
    public.is_tournament_organizer(tournament_id) OR
    (public.is_scorer() AND scorer_id = auth.uid())
  );

-- DELETE: Super Admin or Tournament Organizer
CREATE POLICY "matches_delete_policy"
  ON public.matches FOR DELETE
  USING (
    public.is_super_admin() OR public.is_tournament_organizer(tournament_id)
  );


-- ==============================================================================
-- 11. MATCH PARTICIPANTS POLICIES
-- ==============================================================================

-- SELECT: participants of published fixtures for spectators (F-02)
CREATE POLICY "participants_select_policy"
  ON public.match_participants FOR SELECT
  USING (public.is_match_tournament_visible(match_id));

-- INSERT: Super Admin or Tournament Organizer (scorers cannot modify bracket participants)
CREATE POLICY "participants_insert_policy"
  ON public.match_participants FOR INSERT
  WITH CHECK (
    public.is_super_admin() OR public.is_match_tournament_organizer(match_id)
  );

-- UPDATE: Super Admin or Tournament Organizer
CREATE POLICY "participants_update_policy"
  ON public.match_participants FOR UPDATE
  USING (
    public.is_super_admin() OR public.is_match_tournament_organizer(match_id)
  )
  WITH CHECK (
    public.is_super_admin() OR public.is_match_tournament_organizer(match_id)
  );

-- DELETE: Super Admin or Tournament Organizer
CREATE POLICY "participants_delete_policy"
  ON public.match_participants FOR DELETE
  USING (
    public.is_super_admin() OR public.is_match_tournament_organizer(match_id)
  );


-- ==============================================================================
-- 12. MATCH GAMES POLICIES
-- ==============================================================================

-- SELECT: games of published fixtures for spectators (F-02)
CREATE POLICY "games_select_policy"
  ON public.match_games FOR SELECT
  USING (public.is_match_tournament_visible(match_id));

-- INSERT: Super Admin, Tournament Organizer, or assigned Scorer
CREATE POLICY "games_insert_policy"
  ON public.match_games FOR INSERT
  WITH CHECK (
    public.is_super_admin() OR
    public.is_match_tournament_organizer(match_id) OR
    public.is_match_scorer(match_id)
  );

-- UPDATE: Super Admin, Tournament Organizer, or assigned Scorer
CREATE POLICY "games_update_policy"
  ON public.match_games FOR UPDATE
  USING (
    public.is_super_admin() OR
    public.is_match_tournament_organizer(match_id) OR
    public.is_match_scorer(match_id)
  )
  WITH CHECK (
    public.is_super_admin() OR
    public.is_match_tournament_organizer(match_id) OR
    public.is_match_scorer(match_id)
  );

-- DELETE: Super Admin or Tournament Organizer (scorers cannot delete games)
CREATE POLICY "games_delete_policy"
  ON public.match_games FOR DELETE
  USING (
    public.is_super_admin() OR public.is_match_tournament_organizer(match_id)
  );


-- ==============================================================================
-- 13. SCORE EVENTS POLICIES
-- ==============================================================================

-- SELECT: score feed of published fixtures for spectators (F-02)
CREATE POLICY "score_events_select_policy"
  ON public.score_events FOR SELECT
  USING (public.is_match_tournament_visible(match_id));

-- INSERT: Assigned Scorer, Tournament Organizer, or Super Admin. Attribution
-- cannot be spoofed: created_by must be the caller or NULL (F-08).
CREATE POLICY "score_events_insert_policy"
  ON public.score_events FOR INSERT
  WITH CHECK (
    (public.is_super_admin() OR
     public.is_match_tournament_organizer(match_id) OR
     public.is_match_scorer(match_id))
    AND (created_by IS NULL OR created_by = auth.uid())
  );

-- UPDATE & DELETE: Strictly disabled (append-only table protected by trigger)
-- No UPDATE or DELETE policies are granted.


-- ==============================================================================
-- 14. COMMENTARIES POLICIES
-- ==============================================================================

-- SELECT: commentary feed of published fixtures for spectators (F-02)
CREATE POLICY "commentaries_select_policy"
  ON public.commentaries FOR SELECT
  USING (public.is_match_tournament_visible(match_id));

-- INSERT: Super Admin, Tournament Organizer, or assigned Scorer. Attribution
-- cannot be spoofed: created_by must be the caller or NULL (F-08).
CREATE POLICY "commentaries_insert_policy"
  ON public.commentaries FOR INSERT
  WITH CHECK (
    (public.is_super_admin() OR
     public.is_match_tournament_organizer(match_id) OR
     public.is_match_scorer(match_id))
    AND (created_by IS NULL OR created_by = auth.uid())
  );

-- UPDATE: Super Admin or Tournament Organizer. Scorers may only insert commentary
-- for their assigned matches and cannot edit existing commentary.
CREATE POLICY "commentaries_update_policy"
  ON public.commentaries FOR UPDATE
  USING (
    public.is_super_admin() OR
    public.is_match_tournament_organizer(match_id)
  )
  WITH CHECK (
    public.is_super_admin() OR
    public.is_match_tournament_organizer(match_id)
  );

-- DELETE: Super Admin or Tournament Organizer
CREATE POLICY "commentaries_delete_policy"
  ON public.commentaries FOR DELETE
  USING (
    public.is_super_admin() OR public.is_match_tournament_organizer(match_id)
  );


-- ==============================================================================
-- 15. AUDIT LOGS POLICIES
-- ==============================================================================

-- SELECT: Restricted exclusively to Super Administrators
CREATE POLICY "audit_logs_select_policy"
  ON public.audit_logs FOR SELECT
  USING (public.is_super_admin());

-- INSERT: Handled exclusively via internal SECURITY DEFINER trigger log_table_audit().
-- Direct client INSERT is prohibited.
CREATE POLICY "audit_logs_insert_policy"
  ON public.audit_logs FOR INSERT
  WITH CHECK (false);

-- UPDATE & DELETE: Strictly prohibited (immutable audit logs)
-- No UPDATE or DELETE policies are created.

-- ==============================================================================
-- 16. POSTGREST GRANTS AND RLS ENABLEMENT
-- ==============================================================================

-- public_profiles is an explicitly projected, security-barrier view (F-09):
-- it exposes NO user directory and NO administrator identities. A caller sees
-- only their own public identity row (anonymous callers see nothing), and the
-- application role column is not projected at all. It runs with its trusted
-- owner so callers need no base-table SELECT privilege to read it.
DROP VIEW IF EXISTS public.public_profiles;
CREATE VIEW public.public_profiles
  WITH (security_barrier = true, security_invoker = false)
AS
  SELECT id, full_name, avatar_url, organization, created_at
  FROM public.profiles
  WHERE id = auth.uid();

GRANT USAGE ON SCHEMA public TO anon, authenticated;
REVOKE ALL PRIVILEGES ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, email, full_name, avatar_url, role, phone, organization, created_at, updated_at
) ON TABLE public.profiles TO authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.profiles TO authenticated;

REVOKE ALL PRIVILEGES ON TABLE public.public_profiles FROM PUBLIC;
GRANT SELECT ON TABLE public.public_profiles TO anon, authenticated;

-- The policy helpers are callable by roles whose policies evaluate them. The
-- role checks inside each helper prevent a database-role-only authorization.
REVOKE ALL ON FUNCTION public.is_super_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_tournament_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_scorer() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_app_role(TEXT[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_tournament_organizer(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_tournament_public(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_match_scorer(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_match_tournament_organizer(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_match_tournament_public(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_player_in_admin_tournaments(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_foreign_active_registration(UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_foreign_active_registration(UUID, UUID) FROM anon;
REVOKE ALL ON FUNCTION public.prevent_scorer_match_reassignment() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_tournament_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_scorer() TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_app_role(TEXT[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_tournament_organizer(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_tournament_public(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_match_scorer(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_match_tournament_organizer(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_match_tournament_public(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_player_in_admin_tournaments(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_tournament_visible(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_match_tournament_visible(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_player_visible_to_admin(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_player_visible_to_scorer(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_foreign_active_registration(UUID, UUID) TO authenticated;

-- Anonymous clients must use the allowlisted view, never the player base table.
-- Authenticated clients get column-level grants that EXCLUDE the PII columns
-- (email, phone, date_of_birth): row visibility is decided by RLS, and PII is
-- served to admins/Super Admins only through admin_player_contacts (F-01).
REVOKE ALL PRIVILEGES ON TABLE public.players FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, full_name, avatar_url, gender, city, country, player_identifier,
  ranking, seed, status, club, created_at
) ON TABLE public.players TO authenticated;
GRANT INSERT (
  id, full_name, avatar_url, gender, city, country, player_identifier,
  ranking, seed, status, club, email, phone, date_of_birth
) ON TABLE public.players TO authenticated;
GRANT UPDATE (
  full_name, avatar_url, gender, city, country, player_identifier,
  ranking, seed, status, club, email, phone, date_of_birth
) ON TABLE public.players TO authenticated;
GRANT DELETE ON TABLE public.players TO authenticated;

CREATE OR REPLACE VIEW public.public_players
  WITH (security_barrier = true, security_invoker = false)
AS
  SELECT
    p.id,
    p.full_name,
    p.avatar_url,
    p.gender,
    p.city,
    p.country,
    p.player_identifier,
    p.ranking,
    p.seed,
    p.status,
    p.club,
    p.created_at
  FROM public.players p
  WHERE EXISTS (
    SELECT 1
    FROM public.tournament_registrations r
    WHERE r.player_id = p.id
      AND public.is_tournament_public(r.tournament_id)
      AND r.status NOT IN ('rejected', 'withdrawn')
  )
  OR EXISTS (
    SELECT 1
    FROM public.team_players tp
    JOIN public.teams tm ON tm.id = tp.team_id
    WHERE tp.player_id = p.id
      AND public.is_tournament_public(tm.tournament_id)
  )
  OR EXISTS (
    SELECT 1
    FROM public.match_participants mp
    JOIN public.matches m ON m.id = mp.match_id
    WHERE p.id IN (mp.player_1_id, mp.player_2_id)
      AND public.is_tournament_public(m.tournament_id)
  );
REVOKE ALL PRIVILEGES ON TABLE public.public_players FROM PUBLIC;
GRANT SELECT ON TABLE public.public_players TO anon, authenticated;

-- admin_player_contacts (F-01): the ONLY client-reachable surface for player PII.
-- Owner-rights, security-barrier view; rows are computed from owned-tournament
-- associations, so spectators and out-of-scope scorers get zero rows. The PII
-- columns are deliberately not granted on the players base table itself.
CREATE OR REPLACE VIEW public.admin_player_contacts
  WITH (security_barrier = true, security_invoker = false)
AS
  SELECT id, email, phone, date_of_birth
  FROM public.players
  WHERE public.is_super_admin() OR public.is_player_visible_to_admin(id);
REVOKE ALL PRIVILEGES ON TABLE public.admin_player_contacts FROM PUBLIC;
GRANT SELECT ON TABLE public.admin_player_contacts TO authenticated;

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commentaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.score_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournaments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_registrations ENABLE ROW LEVEL SECURITY;
