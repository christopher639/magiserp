CREATE OR REPLACE FUNCTION public.login_parent_with_session(
  p_admission_number text,
  p_password text,
  p_session_token text,
  p_expires_at text DEFAULT NULL
)
RETURNS TABLE (learner jsonb, expires_at text)
LANGUAGE plpgsql
AS $$
DECLARE
  matched_learner_id uuid;
  effective_expiry timestamptz;
  normalized_admission text := lower(btrim(coalesce(p_admission_number, '')));
  normalized_password text := lower(btrim(coalesce(p_password, '')));
BEGIN
  IF normalized_admission = ''
    OR normalized_password = ''
    OR coalesce(p_session_token, '') !~ '^parent_[A-Za-z0-9_-]{16,128}$'
  THEN
    RETURN;
  END IF;

  effective_expiry := CURRENT_TIMESTAMP + interval '24 hours';

  SELECT l.id INTO matched_learner_id
  FROM public.learners AS l
  JOIN public.parents AS p ON p.id = l.parent_id
  WHERE lower(btrim(l.admission_number)) = normalized_admission
    AND (l.status IS NULL OR lower(btrim(l.status)) NOT IN ('inactive', 'graduated', 'transferred'))
    AND (
      normalized_password = normalized_admission
      OR normalized_password = lower(btrim(coalesce(l.birth_certificate_number, '')))
    )
  ORDER BY l.id
  LIMIT 1;

  IF matched_learner_id IS NULL THEN
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.parent_sessions AS s WHERE s.session_token = p_session_token
  ) THEN
    RETURN;
  END IF;

  INSERT INTO public.parent_sessions (learner_id, session_token, expires_at, last_accessed)
  VALUES (matched_learner_id, p_session_token, effective_expiry::text, CURRENT_TIMESTAMP::text);

  RETURN QUERY
  SELECT to_jsonb(l), effective_expiry::text
  FROM public.learners AS l
  WHERE l.id = matched_learner_id;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS ux_parent_sessions_session_token
  ON public.parent_sessions(session_token);

CREATE OR REPLACE FUNCTION public.validate_parent_session(p_session_token text)
RETURNS TABLE (id uuid, learner_id uuid, learner jsonb, expires_at text)
LANGUAGE sql STABLE
AS $$
  SELECT s.id, s.learner_id, to_jsonb(l), s.expires_at
  FROM public.parent_sessions AS s
  JOIN public.learners AS l ON l.id = s.learner_id
  JOIN public.parents AS p ON p.id = l.parent_id
  WHERE s.session_token = p_session_token
    AND s.expires_at::timestamptz > CURRENT_TIMESTAMP
  ORDER BY s.created_at DESC
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.delete_parent_session(p_session_token text)
RETURNS void
LANGUAGE sql
AS $$
  DELETE FROM public.parent_sessions
  WHERE session_token = p_session_token;
$$;
