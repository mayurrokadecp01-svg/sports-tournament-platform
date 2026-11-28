-- Super Admin reviewed access requests and attributed, database-committed commentary.

CREATE TABLE public.access_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  requested_role VARCHAR(50) NOT NULL CHECK (requested_role IN ('tournament_admin', 'scorer')),
  message TEXT CHECK (message IS NULL OR length(message) <= 1000),
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  review_note TEXT CHECK (review_note IS NULL OR length(review_note) <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT access_requests_review_state CHECK (
    (status = 'pending' AND reviewed_by IS NULL AND reviewed_at IS NULL) OR
    (status IN ('approved', 'rejected') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX uq_access_requests_one_pending_per_user
  ON public.access_requests (user_id) WHERE status = 'pending';
CREATE INDEX idx_access_requests_status_created
  ON public.access_requests (status, created_at DESC);

ALTER TABLE public.access_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY access_requests_read_owner_or_super_admin ON public.access_requests
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_super_admin());
CREATE POLICY access_requests_create_self ON public.access_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND status = 'pending'
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    AND auth.role() = 'authenticated'
  );
GRANT SELECT, INSERT ON public.access_requests TO authenticated;
REVOKE ALL ON public.access_requests FROM PUBLIC, anon;
GRANT ALL ON public.access_requests TO service_role;

CREATE OR REPLACE FUNCTION public.review_access_request(
  p_request_id UUID,
  p_decision VARCHAR,
  p_review_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_request public.access_requests%ROWTYPE;
  v_old_role VARCHAR(50);
  v_reviewer_email VARCHAR(255);
BEGIN
  IF auth.role() <> 'authenticated' OR NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Only an authenticated Super Admin can review access requests.';
  END IF;
  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Decision must be approved or rejected.';
  END IF;
  IF p_review_note IS NOT NULL AND length(p_review_note) > 1000 THEN
    RAISE EXCEPTION 'Review note must be 1000 characters or fewer.';
  END IF;

  SELECT * INTO v_request FROM public.access_requests
   WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Access request was not found.'; END IF;
  IF v_request.status <> 'pending' THEN
    RAISE EXCEPTION 'This access request has already been reviewed.';
  END IF;
  IF v_request.user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot review your own access request.';
  END IF;

  IF p_decision = 'approved' THEN
    SELECT role INTO v_old_role FROM public.profiles WHERE id = v_request.user_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'The requesting user profile no longer exists.'; END IF;
    IF v_old_role = 'super_admin' THEN
      RAISE EXCEPTION 'An access request cannot change a Super Admin account.';
    END IF;
    UPDATE public.profiles SET role = v_request.requested_role WHERE id = v_request.user_id;
  END IF;

  UPDATE public.access_requests SET
    status = p_decision,
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    review_note = NULLIF(btrim(p_review_note), '')
  WHERE id = p_request_id
  RETURNING * INTO v_request;

  SELECT email INTO v_reviewer_email FROM public.profiles WHERE id = auth.uid();
  INSERT INTO public.audit_logs (
    table_name, record_id, action, old_data, new_data, performed_by, performed_by_email
  ) VALUES (
    'access_requests', v_request.id, 'UPDATE',
    jsonb_build_object('status', 'pending', 'requested_role', v_request.requested_role),
    jsonb_build_object('status', p_decision, 'requested_role', v_request.requested_role,
                       'review_note', v_request.review_note, 'user_id', v_request.user_id),
    auth.uid(), v_reviewer_email
  );
  RETURN to_jsonb(v_request);
END;
$$;

REVOKE ALL ON FUNCTION public.review_access_request(UUID, VARCHAR, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_access_request(UUID, VARCHAR, TEXT) TO authenticated;

ALTER TABLE public.commentaries ADD COLUMN author_name TEXT;
GRANT SELECT (author_name) ON public.commentaries TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_match_commentary(
  p_match_id UUID,
  p_game_number INTEGER,
  p_score_snapshot VARCHAR,
  p_text TEXT,
  p_type VARCHAR DEFAULT 'manual'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_author TEXT;
  v_result JSONB;
BEGIN
  IF NULLIF(btrim(p_text), '') IS NULL THEN
    RAISE EXCEPTION 'Commentary text is required.';
  END IF;
  IF p_type NOT IN ('auto', 'manual', 'highlight', 'milestone') THEN
    RAISE EXCEPTION 'Invalid commentary type.';
  END IF;
  SELECT full_name INTO v_author FROM public.profiles WHERE id = auth.uid();
  INSERT INTO public.commentaries (
    match_id, game_number, score_snapshot, text, type, created_by, author_name
  ) VALUES (
    p_match_id, p_game_number, p_score_snapshot, btrim(p_text), p_type, auth.uid(),
    COALESCE(NULLIF(btrim(v_author), ''), 'Match Official')
  ) RETURNING jsonb_build_object(
    'id', id, 'match_id', match_id, 'game_number', game_number,
    'score_snapshot', score_snapshot, 'text', text, 'type', type,
    'created_at', created_at, 'author_name', author_name
  ) INTO v_result;
  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.create_match_commentary(UUID, INTEGER, VARCHAR, TEXT, VARCHAR) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_match_commentary(UUID, INTEGER, VARCHAR, TEXT, VARCHAR) TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public'
      AND tablename = 'access_requests'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.access_requests;
  END IF;
END;
$$;
