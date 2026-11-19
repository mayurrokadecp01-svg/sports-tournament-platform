-- ==============================================================================
-- NV Sport / SmashPoint Platform - Milestone 3.3a Security Hardening
-- Follow-up migration: adjusts Milestone 3.2 triggers ONLY (no schema changes,
-- no policy changes, no history rewrite of 20261119000000_initial_schema.sql).
-- Target: Supabase PostgreSQL 16
--
-- F-06: sync_court_match_status() becomes SECURITY DEFINER.
--   The AFTER trigger on matches executes UPDATE public.courts AS THE CALLING
--   USER. Under Milestone 3.3 RLS, a scorer updating their assigned match is
--   neither the tournament organizer nor a Super Admin, so courts_update_policy
--   silently FILTERED the trigger's UPDATE (0 rows, no error) and the
--   denormalized courts.current_match_id pointer was never set or cleared for
--   scorer-driven transitions. Running the sync body as the table owner closes
--   that gap. This is NOT a privilege escalation: the function is a fixed-logic
--   trigger body with no caller-controlled SQL, it only ever touches the court
--   already bound to the match being transitioned (courts.current_match_id /
--   matches.court_id), and the composite FK plus
--   trg_prevent_scorer_match_reassignment guarantee a scorer can never point a
--   match at a foreign tournament's court. search_path is pinned.
--
-- F-07: role changes are now audit logged.
--   Milestone 3.2 audited tournaments, tournament_registrations and matches but
--   NOT profiles.role — the most security-relevant mutation. This migration
--   attaches log_table_audit() to profiles for role changes (WHEN-guarded so
--   ordinary profile edits are not logged).
-- ==============================================================================

-- F-06: replace the function body; the trigger trg_sync_court_match_status
-- (created by Milestone 3.2) keeps pointing at this OID, so the trigger itself
-- is not recreated.
CREATE OR REPLACE FUNCTION public.sync_court_match_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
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

REVOKE ALL ON FUNCTION public.sync_court_match_status() FROM PUBLIC;

-- F-07: audit-log every profile role change (bootstrap, promotion, demotion).
-- log_table_audit() is SECURITY DEFINER, so the audit row is written even when
-- the actor's own INSERT policy on audit_logs (WITH CHECK (false)) would block
-- a direct client insert.
CREATE TRIGGER audit_profiles_role
  AFTER UPDATE OF role ON public.profiles
  FOR EACH ROW
  WHEN (OLD.role IS DISTINCT FROM NEW.role)
  EXECUTE FUNCTION public.log_table_audit();

-- F-02/requirement: BEFORE-validation triggers must validate against the TRUE
-- data state regardless of caller visibility. Under Milestone 3.3 RLS, these
-- triggers run before the INSERT/UPDATE with-check and read rows in the
-- caller's context; for cross-tenant writes the referenced rows are
-- RLS-invisible, so the trigger would fail with a misleading integrity message
-- ("does not exist") instead of letting RLS deliver the authorization denial.
-- Converting the three data-reading VALIDATION triggers to SECURITY DEFINER
-- keeps integrity global (they see all rows, fail closed on real violations)
-- while authorization remains governed exclusively by RLS. Locking behaviour
-- (FOR SHARE / FOR UPDATE) is unchanged; these functions never use auth.uid().
CREATE OR REPLACE FUNCTION public.validate_registration_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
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

CREATE OR REPLACE FUNCTION public.validate_match_category_consistency()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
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

CREATE OR REPLACE FUNCTION public.validate_match_participant_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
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

REVOKE ALL ON FUNCTION public.validate_registration_integrity() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.validate_match_category_consistency() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.validate_match_participant_integrity() FROM PUBLIC;
