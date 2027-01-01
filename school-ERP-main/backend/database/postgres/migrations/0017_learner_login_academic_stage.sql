DROP FUNCTION IF EXISTS public.login_learner_with_session(text, text, text, text);

CREATE FUNCTION public.login_learner_with_session(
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
  transport_mode text, transport_route_id uuid, updated_at text, user_id uuid,
  academic_stage text, expires_at text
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

  RETURN QUERY
  SELECT
    l.admission_number, l.allergies, l.assessment_number, l.birth_certificate_number,
    l.blood_type, l.boarding_status, l.book_fees_amount, l.created_at,
    l.current_grade_id, l.current_stream_id, l.date_of_birth,
    l.emergency_contact, l.emergency_phone, l.enrollment_date, l.first_name,
    l.gender, l.has_book_fees, l.has_transport, l.house_id, l.id,
    l.is_staff_child, l.last_name, l.medical_info, l.parent_id, l.photo_url,
    l.pickup_point, l.previous_grade, l.previous_school, l.reason_for_transfer,
    l.religion, l.status, l.status_changed_at, l.transport_fee_amount,
    l.transport_mode, l.transport_route_id, l.updated_at, l.user_id,
    l.academic_stage, p_expires_at
  FROM public.learners AS l
  WHERE l.id = learner_id;
END;
$$;
