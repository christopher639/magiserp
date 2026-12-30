CREATE OR REPLACE FUNCTION public.login_learner_with_session(
  p_admission text, p_password text, p_session_token text, p_expires_at text
)
RETURNS TABLE (
  admission_number text, allergies text, assessment_number text, birth_certificate_number text,
  blood_type text, boarding_status text, book_fees_amount numeric, created_at text,
  current_grade_id uuid, current_stream_id uuid, date_of_birth text,
  emergency_contact text, emergency_phone text, enrollment_date text, first_name text,
  gender text, has_book_fees boolean, has_transport boolean, house_id uuid, id uuid,
  is_staff_child boolean, last_name text, medical_info text, parent_id uuid, photo_url text,
  pickup_point text, previous_grade text, previous_school text, reason_for_transfer text,
  religion text, status text, status_changed_at text, transport_fee_amount numeric,
  transport_mode text, transport_route_id uuid, updated_at text, user_id uuid, expires_at text
)
LANGUAGE plpgsql
AS $$
DECLARE
  learner_id uuid;
  normalized_admission text := lower(btrim(coalesce(p_admission, '')));
  normalized_password text := lower(btrim(coalesce(p_password, '')));
BEGIN
  IF normalized_admission = '' OR normalized_password = '' THEN
    RETURN;
  END IF;

  SELECT l.id INTO learner_id
  FROM public.learners AS l
  WHERE lower(btrim(l.admission_number)) = normalized_admission
    AND (l.status IS NULL OR lower(btrim(l.status)) NOT IN ('inactive', 'graduated', 'transferred'))
    AND (normalized_password = normalized_admission
      OR normalized_password = lower(btrim(coalesce(l.birth_certificate_number, ''))))
  ORDER BY l.id
  LIMIT 1;

  IF learner_id IS NULL THEN RETURN; END IF;

  INSERT INTO public.learner_sessions (learner_id, session_token, expires_at, last_accessed)
  VALUES (learner_id, p_session_token, p_expires_at, CURRENT_TIMESTAMP::text);

  RETURN QUERY SELECT l.*, p_expires_at FROM public.learners AS l WHERE l.id = learner_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_learner_credentials(_admission text, _birth text)
RETURNS SETOF public.learners
LANGUAGE sql STABLE
AS $$
  SELECT l.*
  FROM public.learners AS l
  WHERE lower(btrim(l.admission_number)) = lower(btrim(coalesce(_admission, '')))
    AND (l.status IS NULL OR lower(btrim(l.status)) NOT IN ('inactive', 'graduated', 'transferred'))
    AND (lower(btrim(coalesce(_birth, ''))) = lower(btrim(coalesce(_admission, '')))
      OR lower(btrim(coalesce(_birth, ''))) = lower(btrim(coalesce(l.birth_certificate_number, ''))))
  ORDER BY l.id
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.validate_learner_session(p_session_token text)
RETURNS TABLE (learner jsonb, expires_at text)
LANGUAGE sql STABLE
AS $$
  SELECT to_jsonb(l), s.expires_at
  FROM public.learner_sessions AS s
  JOIN public.learners AS l ON l.id = s.learner_id
  WHERE s.session_token = p_session_token
    AND s.expires_at::timestamptz > CURRENT_TIMESTAMP
  ORDER BY s.created_at DESC
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_learner_portal_status(p_admission text)
RETURNS TABLE (portal_status text)
LANGUAGE sql STABLE
AS $$
  SELECT COALESCE((
    SELECT CASE
      WHEN l.status IS NULL OR lower(btrim(l.status)) = 'active' THEN 'active'
      ELSE lower(btrim(l.status))
    END
    FROM public.learners AS l
    WHERE lower(btrim(l.admission_number)) = lower(btrim(coalesce(p_admission, '')))
    ORDER BY l.id
    LIMIT 1
  ), 'not_found');
$$;
