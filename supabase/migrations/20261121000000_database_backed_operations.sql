-- Transactional fixture creation and Realtime delivery for the application data model.
-- The RPC is SECURITY INVOKER: table grants, RLS policies, and integrity triggers
-- remain the authorization boundary for every inserted row.

CREATE TABLE public.platform_settings (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
  points_per_game INTEGER NOT NULL DEFAULT 21 CHECK (points_per_game BETWEEN 1 AND 29),
  point_cap INTEGER NOT NULL DEFAULT 30 CHECK (point_cap BETWEEN 2 AND 50),
  lead_to_win INTEGER NOT NULL DEFAULT 2 CHECK (lead_to_win BETWEEN 1 AND 10),
  decider_swap_point INTEGER NOT NULL DEFAULT 11 CHECK (decider_swap_point BETWEEN 1 AND 29),
  audio_beep BOOLEAN NOT NULL DEFAULT TRUE,
  auto_commentary BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT platform_settings_point_cap_after_target CHECK (point_cap > points_per_game),
  CONSTRAINT platform_settings_swap_before_cap CHECK (decider_swap_point < point_cap)
);

INSERT INTO public.platform_settings (id) VALUES (TRUE)
ON CONFLICT (id) DO NOTHING;

CREATE TRIGGER set_platform_settings_updated_at
  BEFORE UPDATE ON public.platform_settings
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE OR REPLACE FUNCTION public.prevent_scoring_rule_change_during_live_matches()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF (OLD.points_per_game, OLD.point_cap, OLD.lead_to_win, OLD.decider_swap_point)
       IS DISTINCT FROM
     (NEW.points_per_game, NEW.point_cap, NEW.lead_to_win, NEW.decider_swap_point)
     AND EXISTS (SELECT 1 FROM public.matches WHERE status = 'live') THEN
    RAISE EXCEPTION 'Scoring rules cannot change while a match is live.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER prevent_live_match_rule_change
  BEFORE UPDATE ON public.platform_settings
  FOR EACH ROW EXECUTE FUNCTION public.prevent_scoring_rule_change_during_live_matches();

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY platform_settings_read_authenticated ON public.platform_settings
  FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY platform_settings_insert_super_admin ON public.platform_settings
  FOR INSERT TO authenticated WITH CHECK (public.is_super_admin());
CREATE POLICY platform_settings_update_super_admin ON public.platform_settings
  FOR UPDATE TO authenticated USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());
GRANT SELECT ON public.platform_settings TO authenticated;
GRANT INSERT, UPDATE ON public.platform_settings TO authenticated;
REVOKE ALL ON public.platform_settings FROM PUBLIC, anon;
GRANT ALL ON public.platform_settings TO service_role;

CREATE OR REPLACE FUNCTION public.create_match_with_participants(
  p_match JSONB,
  p_participants JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_match_id UUID;
  v_tournament_id UUID;
  v_match_number INTEGER;
BEGIN
  IF jsonb_typeof(p_match) <> 'object'
     OR jsonb_typeof(p_participants) <> 'array'
     OR jsonb_array_length(p_participants) <> 2 THEN
    RAISE EXCEPTION 'A fixture requires match details and exactly two participants.';
  END IF;

  v_tournament_id := (p_match->>'tournament_id')::UUID;
  PERFORM 1 FROM public.tournaments WHERE id = v_tournament_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Tournament was not found or is not accessible.'; END IF;
  SELECT COALESCE(MAX(match_number), 0) + 1 INTO v_match_number
    FROM public.matches WHERE tournament_id = v_tournament_id;

  INSERT INTO public.matches (
    tournament_id, category_id, category, match_type, round_name, match_number,
    court_id, scheduled_time, status, scorer_id, scorer_name, current_game
  ) VALUES (
    v_tournament_id,
    NULLIF(p_match->>'category_id', '')::UUID,
    p_match->>'category',
    p_match->>'match_type',
    p_match->>'round_name',
    v_match_number,
    NULLIF(p_match->>'court_id', '')::UUID,
    (p_match->>'scheduled_time')::TIMESTAMPTZ,
    COALESCE(p_match->>'status', 'scheduled'),
    NULLIF(p_match->>'scorer_id', '')::UUID,
    NULLIF(p_match->>'scorer_name', ''),
    COALESCE(NULLIF(p_match->>'current_game', '')::INTEGER, 1)
  ) RETURNING id INTO v_match_id;

  INSERT INTO public.match_participants (
    match_id, side, name, is_team, player_1_id, player_2_id, team_id, seed, country
  )
  SELECT
    v_match_id,
    participant->>'side',
    participant->>'name',
    COALESCE((participant->>'is_team')::BOOLEAN, FALSE),
    (participant->>'player_1_id')::UUID,
    NULLIF(participant->>'player_2_id', '')::UUID,
    NULLIF(participant->>'team_id', '')::UUID,
    NULLIF(participant->>'seed', '')::INTEGER,
    NULLIF(participant->>'country', '')
  FROM jsonb_array_elements(p_participants) AS participant;

  RETURN v_match_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_match_with_participants(JSONB, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_match_with_participants(JSONB, JSONB) TO authenticated;

-- Scorer assignment details are needed by authenticated operators; public
-- spectator clients continue to receive only the least-privilege column list.
GRANT SELECT (scorer_id, scorer_name) ON TABLE public.matches TO authenticated;

CREATE OR REPLACE FUNCTION public.record_match_point(
  p_match_id UUID,
  p_awarded_to VARCHAR,
  p_idempotency_key VARCHAR
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_match public.matches%ROWTYPE;
  v_game public.match_games%ROWTYPE;
  v_event_id UUID;
  v_event_number INTEGER;
  v_score_a INTEGER;
  v_score_b INTEGER;
  v_winner VARCHAR(5);
  v_match_winner VARCHAR(5);
  v_completed_games INTEGER;
  v_result JSONB;
  v_points_per_game INTEGER := 21;
  v_point_cap INTEGER := 30;
  v_lead_to_win INTEGER := 2;
BEGIN
  IF p_awarded_to NOT IN ('A', 'B') OR NULLIF(p_idempotency_key, '') IS NULL THEN
    RAISE EXCEPTION 'A valid point winner and idempotency key are required.';
  END IF;

  SELECT * INTO v_match FROM public.matches WHERE id = p_match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Match was not found or is not accessible.'; END IF;

  SELECT to_jsonb(e) - 'idempotency_key' - 'created_by' INTO v_result
    FROM public.score_events e
   WHERE e.match_id = p_match_id AND e.idempotency_key = p_idempotency_key;
  IF v_result IS NOT NULL THEN RETURN v_result; END IF;

  IF v_match.status NOT IN ('ready', 'live') THEN
    RAISE EXCEPTION 'Points can only be recorded for a ready or live match.';
  END IF;

  SELECT settings.points_per_game, settings.point_cap, settings.lead_to_win
    INTO v_points_per_game, v_point_cap, v_lead_to_win
    FROM public.platform_settings settings WHERE settings.id = TRUE FOR SHARE;
  v_points_per_game := COALESCE(v_points_per_game, 21);
  v_point_cap := COALESCE(v_point_cap, 30);
  v_lead_to_win := COALESCE(v_lead_to_win, 2);

  INSERT INTO public.match_games(match_id, game_number)
  VALUES (p_match_id, v_match.current_game)
  ON CONFLICT (match_id, game_number) DO NOTHING;
  SELECT * INTO v_game FROM public.match_games
   WHERE match_id = p_match_id AND game_number = v_match.current_game FOR UPDATE;

  v_score_a := v_game.side_a_score + CASE WHEN p_awarded_to = 'A' THEN 1 ELSE 0 END;
  v_score_b := v_game.side_b_score + CASE WHEN p_awarded_to = 'B' THEN 1 ELSE 0 END;
  IF v_score_a >= v_point_cap THEN v_winner := 'A';
  ELSIF v_score_b >= v_point_cap THEN v_winner := 'B';
  ELSIF v_score_a >= v_points_per_game AND v_score_a - v_score_b >= v_lead_to_win THEN v_winner := 'A';
  ELSIF v_score_b >= v_points_per_game AND v_score_b - v_score_a >= v_lead_to_win THEN v_winner := 'B';
  END IF;

  SELECT COALESCE(MAX(event_number), 0) + 1 INTO v_event_number
    FROM public.score_events WHERE match_id = p_match_id;
  INSERT INTO public.score_events (
    match_id, event_number, game_number, type, awarded_to, side_a_score, side_b_score,
    server_side, server_court, description, is_undoable, idempotency_key, created_by
  ) VALUES (
    p_match_id, v_event_number, v_match.current_game, 'point_awarded', p_awarded_to,
    v_score_a, v_score_b, p_awarded_to,
    CASE WHEN (CASE WHEN p_awarded_to = 'A' THEN v_score_a ELSE v_score_b END) % 2 = 0 THEN 'right' ELSE 'left' END,
    'Point awarded to Side ' || p_awarded_to, TRUE, p_idempotency_key, auth.uid()
  ) RETURNING id INTO v_event_id;

  UPDATE public.match_games SET
    side_a_score = v_score_a,
    side_b_score = v_score_b,
    winner_side = v_winner,
    is_completed = v_winner IS NOT NULL
   WHERE id = v_game.id;

  IF v_winner IS NOT NULL THEN
    INSERT INTO public.score_events (
      match_id, event_number, game_number, type, side_a_score, side_b_score,
      server_side, description, is_undoable, created_by
    ) VALUES (
      p_match_id, v_event_number + 1, v_match.current_game, 'game_completed',
      v_score_a, v_score_b, p_awarded_to, 'Game won by Side ' || v_winner, FALSE, auth.uid()
    );
    SELECT COUNT(*) INTO v_completed_games FROM public.match_games
     WHERE match_id = p_match_id AND is_completed AND winner_side = v_winner;
    IF v_completed_games >= 2 THEN
      v_match_winner := v_winner;
      INSERT INTO public.score_events (
        match_id, event_number, game_number, type, side_a_score, side_b_score,
        server_side, description, is_undoable, created_by
      ) VALUES (
        p_match_id, v_event_number + 2, v_match.current_game, 'match_completed',
        v_score_a, v_score_b, p_awarded_to, 'Match won by Side ' || v_winner, FALSE, auth.uid()
      );
    END IF;
  END IF;

  UPDATE public.matches SET
    status = CASE WHEN v_match_winner IS NOT NULL THEN 'completed' ELSE 'live' END,
    start_time = COALESCE(start_time, now()),
    end_time = CASE WHEN v_match_winner IS NOT NULL THEN now() ELSE NULL END,
    winner_side = v_match_winner,
    current_game = CASE WHEN v_winner IS NOT NULL AND v_match_winner IS NULL THEN v_match.current_game + 1 ELSE v_match.current_game END
   WHERE id = p_match_id;

  SELECT to_jsonb(e) - 'idempotency_key' - 'created_by' INTO v_result
    FROM public.score_events e WHERE e.id = v_event_id;
  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.record_match_point(UUID, VARCHAR, VARCHAR) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_match_point(UUID, VARCHAR, VARCHAR) TO authenticated;

CREATE OR REPLACE FUNCTION public.undo_last_match_point(
  p_match_id UUID,
  p_idempotency_key VARCHAR
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_match public.matches%ROWTYPE;
  v_target public.score_events%ROWTYPE;
  v_event_number INTEGER;
  v_score_a INTEGER;
  v_score_b INTEGER;
  v_event_id UUID;
  v_result JSONB;
BEGIN
  SELECT * INTO v_match FROM public.matches WHERE id = p_match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Match was not found or is not accessible.'; END IF;

  SELECT to_jsonb(e) - 'idempotency_key' - 'created_by' INTO v_result
    FROM public.score_events e
   WHERE e.match_id = p_match_id AND e.idempotency_key = p_idempotency_key;
  IF v_result IS NOT NULL THEN RETURN v_result; END IF;

  SELECT point.* INTO v_target FROM public.score_events AS point
   WHERE point.match_id = p_match_id AND point.type = 'point_awarded'
     AND NOT EXISTS (
       SELECT 1 FROM public.score_events undo
        WHERE undo.match_id = p_match_id AND undo.type = 'point_undone'
          AND undo.undone_event_id = point.id
     )
   ORDER BY point.event_number DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'There is no recorded point to undo.'; END IF;

  SELECT
    COUNT(*) FILTER (WHERE awarded_to = 'A')::INTEGER,
    COUNT(*) FILTER (WHERE awarded_to = 'B')::INTEGER
    INTO v_score_a, v_score_b
    FROM public.score_events point
   WHERE point.match_id = p_match_id
     AND point.game_number = v_target.game_number
     AND point.type = 'point_awarded'
     AND point.event_number < v_target.event_number
     AND NOT EXISTS (
       SELECT 1 FROM public.score_events undo
        WHERE undo.match_id = p_match_id AND undo.type = 'point_undone'
          AND undo.undone_event_id = point.id
     );

  SELECT COALESCE(MAX(event_number), 0) + 1 INTO v_event_number
    FROM public.score_events WHERE match_id = p_match_id;
  INSERT INTO public.score_events (
    match_id, event_number, game_number, type, side_a_score, side_b_score,
    server_side, server_court, description, is_undoable, undone_event_id,
    idempotency_key, created_by
  ) VALUES (
    p_match_id, v_event_number, v_target.game_number, 'point_undone', v_score_a,
    v_score_b, v_target.server_side, 'right', 'Last point undone by the match official.',
    FALSE, v_target.id, p_idempotency_key, auth.uid()
  ) RETURNING id INTO v_event_id;

  UPDATE public.match_games SET side_a_score = v_score_a, side_b_score = v_score_b,
    winner_side = NULL, is_completed = FALSE
   WHERE match_id = p_match_id AND game_number = v_target.game_number;
  UPDATE public.matches SET current_game = v_target.game_number, status = 'live',
    winner_side = NULL, end_time = NULL WHERE id = p_match_id;

  RETURN (
    SELECT to_jsonb(event_row) - 'idempotency_key' - 'created_by'
      FROM public.score_events event_row WHERE event_row.id = v_event_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.undo_last_match_point(UUID, VARCHAR) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.undo_last_match_point(UUID, VARCHAR) TO authenticated;

CREATE OR REPLACE VIEW public.tournament_statistics
  WITH (security_invoker = true)
AS
  WITH roster AS (
    SELECT registration.tournament_id, registration.player_id
      FROM public.tournament_registrations registration
     WHERE registration.player_id IS NOT NULL
       AND registration.status NOT IN ('rejected', 'withdrawn')
    UNION
    SELECT registration.tournament_id, membership.player_id
      FROM public.tournament_registrations registration
      JOIN public.team_players membership ON membership.team_id = registration.team_id
     WHERE registration.team_id IS NOT NULL
       AND registration.status NOT IN ('rejected', 'withdrawn')
  )
  SELECT tournament.id AS tournament_id,
         (SELECT COUNT(DISTINCT roster.player_id) FROM roster WHERE roster.tournament_id = tournament.id)::INTEGER AS total_players,
         (SELECT COUNT(*) FROM public.matches match WHERE match.tournament_id = tournament.id)::INTEGER AS total_matches,
         (SELECT COUNT(*) FROM public.courts court WHERE court.tournament_id = tournament.id)::INTEGER AS total_courts
    FROM public.tournaments tournament;
GRANT SELECT ON public.tournament_statistics TO anon, authenticated;

-- Supabase Realtime must publish committed row changes for connected clients.
DO $$
DECLARE
  v_table TEXT;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'tournaments', 'tournament_categories', 'players', 'teams', 'team_players',
    'courts', 'matches', 'match_participants', 'match_games', 'score_events',
    'commentaries', 'profiles', 'tournament_registrations', 'platform_settings'
  ] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = v_table
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_table);
    END IF;
  END LOOP;
END;
$$;
