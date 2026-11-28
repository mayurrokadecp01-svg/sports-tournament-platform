-- Atomic doubles team operations and tournament/category integrity.
-- Functions execute as the calling API role; existing RLS policies remain authoritative.

CREATE OR REPLACE FUNCTION public.validate_team_tournament_category()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.tournament_categories tc
    WHERE tc.tournament_id = NEW.tournament_id
      AND tc.category = NEW.category
  ) THEN
    RAISE EXCEPTION
      'Team category "%" is not configured for tournament %.',
      NEW.category, NEW.tournament_id
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_team_tournament_category
  BEFORE INSERT OR UPDATE OF tournament_id, category ON public.teams
  FOR EACH ROW EXECUTE FUNCTION public.validate_team_tournament_category();

CREATE OR REPLACE FUNCTION public.prevent_category_change_with_teams()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF (NEW.tournament_id, NEW.category) IS DISTINCT FROM
     (OLD.tournament_id, OLD.category)
     AND EXISTS (
       SELECT 1
       FROM public.teams tm
       WHERE tm.tournament_id = OLD.tournament_id
         AND tm.category = OLD.category
     )
  THEN
    RAISE EXCEPTION
      'Category % cannot be changed while teams use its tournament/category pair.',
      OLD.id
      USING ERRCODE = '23503';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_prevent_category_change_with_teams
  BEFORE UPDATE OF tournament_id, category ON public.tournament_categories
  FOR EACH ROW EXECUTE FUNCTION public.prevent_category_change_with_teams();

CREATE OR REPLACE FUNCTION public.prevent_category_delete_with_teams()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  -- Permit a tournament-level cascade; guard direct category deletion.
  IF pg_trigger_depth() = 1 AND EXISTS (
    SELECT 1
    FROM public.teams tm
    WHERE tm.tournament_id = OLD.tournament_id
      AND tm.category = OLD.category
  ) THEN
    RAISE EXCEPTION
      'Category % cannot be deleted while teams in this tournament use it.',
      OLD.id
      USING ERRCODE = '23503';
  END IF;

  RETURN OLD;
END;
$$;

CREATE TRIGGER trg_prevent_category_delete_with_teams
  BEFORE DELETE ON public.tournament_categories
  FOR EACH ROW EXECUTE FUNCTION public.prevent_category_delete_with_teams();

CREATE OR REPLACE FUNCTION public.assert_team_has_two_players()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_team_ids UUID[];
  v_team_id UUID;
  v_member_count INTEGER;
BEGIN
  IF TG_TABLE_NAME = 'teams' THEN
    IF TG_OP = 'DELETE' THEN
      RETURN NULL;
    END IF;
    v_team_ids := ARRAY[NEW.id];
  ELSIF TG_OP = 'INSERT' THEN
    v_team_ids := ARRAY[NEW.team_id];
  ELSIF TG_OP = 'DELETE' THEN
    v_team_ids := ARRAY[OLD.team_id];
  ELSE
    v_team_ids := ARRAY[OLD.team_id, NEW.team_id];
  END IF;

  FOREACH v_team_id IN ARRAY v_team_ids LOOP
    IF v_team_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.teams WHERE id = v_team_id
    ) THEN
      CONTINUE;
    END IF;

    SELECT COUNT(*) INTO v_member_count
    FROM public.team_players
    WHERE team_id = v_team_id;

    IF v_member_count <> 2 THEN
      RAISE EXCEPTION
        'Doubles team % must have exactly two distinct player memberships; found %.',
        v_team_id, v_member_count
        USING ERRCODE = '23514';
    END IF;
  END LOOP;

  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER trg_assert_team_has_two_players
  AFTER INSERT OR UPDATE OR DELETE ON public.teams
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.assert_team_has_two_players();

CREATE CONSTRAINT TRIGGER trg_assert_team_players_has_two_members
  AFTER INSERT OR UPDATE OR DELETE ON public.team_players
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.assert_team_has_two_players();

CREATE OR REPLACE FUNCTION public.create_tournament_team_with_players(
  p_tournament_id UUID,
  p_name TEXT,
  p_category TEXT,
  p_seed INTEGER,
  p_player_ids UUID[]
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_team_id UUID;
BEGIN
  IF NOT (
    public.is_super_admin()
    OR public.is_tournament_organizer(p_tournament_id)
  ) THEN
    RAISE EXCEPTION 'Not authorized to manage teams for this tournament.'
      USING ERRCODE = '42501';
  END IF;

  IF p_name IS NULL OR length(btrim(p_name)) = 0 OR length(btrim(p_name)) > 255 THEN
    RAISE EXCEPTION 'Team name is required and must be 255 characters or fewer.'
      USING ERRCODE = '22023';
  END IF;

  IF p_player_ids IS NULL
     OR cardinality(p_player_ids) <> 2
     OR p_player_ids[1] IS NULL
     OR p_player_ids[2] IS NULL
     OR p_player_ids[1] = p_player_ids[2]
  THEN
    RAISE EXCEPTION 'A doubles team requires two distinct players.'
      USING ERRCODE = '22023';
  END IF;

  IF p_category IS NULL
     OR p_category NOT IN ('mens_doubles', 'womens_doubles', 'mixed_doubles')
  THEN
    RAISE EXCEPTION 'Select a valid doubles category.'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.teams (name, tournament_id, category, seed)
  VALUES (btrim(p_name), p_tournament_id, p_category, p_seed)
  RETURNING id INTO v_team_id;

  INSERT INTO public.team_players (team_id, player_id)
  SELECT v_team_id, member_id
  FROM unnest(p_player_ids) AS members(member_id);

  RETURN v_team_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_tournament_team_with_players(
  p_team_id UUID,
  p_tournament_id UUID,
  p_name TEXT,
  p_category TEXT,
  p_seed INTEGER,
  p_player_ids UUID[]
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_current_player_ids UUID[];
  v_new_player_ids UUID[];
BEGIN
  IF NOT (
    public.is_super_admin()
    OR public.is_tournament_organizer(p_tournament_id)
  ) THEN
    RAISE EXCEPTION 'Not authorized to manage teams for this tournament.'
      USING ERRCODE = '42501';
  END IF;

  IF p_name IS NULL OR length(btrim(p_name)) = 0 OR length(btrim(p_name)) > 255 THEN
    RAISE EXCEPTION 'Team name is required and must be 255 characters or fewer.'
      USING ERRCODE = '22023';
  END IF;

  IF p_player_ids IS NULL
     OR cardinality(p_player_ids) <> 2
     OR p_player_ids[1] IS NULL
     OR p_player_ids[2] IS NULL
     OR p_player_ids[1] = p_player_ids[2]
  THEN
    RAISE EXCEPTION 'A doubles team requires two distinct players.'
      USING ERRCODE = '22023';
  END IF;

  IF p_category IS NULL
     OR p_category NOT IN ('mens_doubles', 'womens_doubles', 'mixed_doubles')
  THEN
    RAISE EXCEPTION 'Select a valid doubles category.'
      USING ERRCODE = '22023';
  END IF;

  PERFORM 1
  FROM public.teams
  WHERE id = p_team_id
    AND tournament_id = p_tournament_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Team was not found or is not available in this tournament.'
      USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.teams
  SET name = btrim(p_name),
      category = p_category,
      seed = p_seed
  WHERE id = p_team_id
    AND tournament_id = p_tournament_id;

  SELECT COALESCE(array_agg(tp.player_id ORDER BY tp.player_id), ARRAY[]::UUID[])
  INTO v_current_player_ids
  FROM public.team_players tp
  WHERE tp.team_id = p_team_id;

  SELECT array_agg(member_id ORDER BY member_id)
  INTO v_new_player_ids
  FROM unnest(p_player_ids) AS members(member_id);

  IF v_current_player_ids IS DISTINCT FROM v_new_player_ids THEN
    DELETE FROM public.team_players
    WHERE team_id = p_team_id;

    INSERT INTO public.team_players (team_id, player_id)
    SELECT p_team_id, member_id
    FROM unnest(p_player_ids) AS members(member_id);
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_tournament_team_with_players(UUID, TEXT, TEXT, INTEGER, UUID[])
  FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.update_tournament_team_with_players(UUID, UUID, TEXT, TEXT, INTEGER, UUID[])
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_tournament_team_with_players(UUID, TEXT, TEXT, INTEGER, UUID[])
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_tournament_team_with_players(UUID, UUID, TEXT, TEXT, INTEGER, UUID[])
  TO authenticated;

-- Rollback: drop the two RPCs, both constraint triggers, the category/team
-- triggers, and their functions. Existing RLS policies and table grants remain unchanged.
