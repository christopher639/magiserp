CREATE OR REPLACE FUNCTION public.change_learner_password_by_session(
  p_session_token text, p_current_password text, p_new_password text
)
RETURNS boolean
LANGUAGE plpgsql
AS $$
DECLARE
  learner_row public.learners%ROWTYPE;
  current_password text := lower(btrim(coalesce(p_current_password, '')));
BEGIN
  SELECT l.* INTO learner_row
  FROM public.learners AS l
  JOIN public.learner_sessions AS s ON s.learner_id = l.id
  WHERE s.session_token = p_session_token AND s.expires_at::timestamptz > CURRENT_TIMESTAMP
  ORDER BY s.created_at DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Your session has expired. Please log in again.'; END IF;

  IF current_password <> lower(btrim(learner_row.admission_number))
     AND current_password <> lower(btrim(coalesce(learner_row.birth_certificate_number, ''))) THEN
    RAISE EXCEPTION 'Current password is incorrect.';
  END IF;
  IF btrim(coalesce(p_new_password, '')) = '' THEN
    RAISE EXCEPTION 'New password cannot be empty.';
  END IF;

  UPDATE public.learners
  SET birth_certificate_number = p_new_password, updated_at = CURRENT_TIMESTAMP::text
  WHERE id = learner_row.id;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_learner_class_teacher(_session_token text, _learner_id uuid)
RETURNS TABLE (teacher_id uuid, first_name text, last_name text, photo_url text, grade_name text, stream_name text)
LANGUAGE sql STABLE
AS $$
  SELECT t.id, t.first_name, t.last_name, t.photo_url, g.name, s.name
  FROM public.learners AS l
  JOIN public.learner_sessions AS ls ON ls.learner_id = l.id
  JOIN public.streams AS s ON s.id = l.current_stream_id
  JOIN public.teachers AS t ON t.id = s.class_teacher_id
  LEFT JOIN public.grades AS g ON g.id = l.current_grade_id
  WHERE l.id = _learner_id AND ls.session_token = _session_token
    AND ls.expires_at::timestamptz > CURRENT_TIMESTAMP;
$$;

CREATE OR REPLACE FUNCTION public.get_parent_teacher_messages_for_learner(_session_token text, _learner_id uuid)
RETURNS TABLE (id uuid, learner_id uuid, teacher_id uuid, stream_id uuid, sender_type text, message text, is_read boolean, created_at text)
LANGUAGE sql STABLE
AS $$
  SELECT m.id, m.learner_id, m.teacher_id, m.stream_id, m.sender_type, m.message, m.is_read, m.created_at
  FROM public.parent_teacher_messages AS m
  WHERE m.learner_id = _learner_id
    AND EXISTS (
      SELECT 1 FROM public.learner_sessions AS s
      WHERE s.learner_id = _learner_id AND s.session_token = _session_token
        AND s.expires_at::timestamptz > CURRENT_TIMESTAMP
    )
  ORDER BY m.created_at ASC;
$$;

CREATE OR REPLACE FUNCTION public.send_parent_teacher_message(
  _session_token text, _learner_id uuid, _message text
)
RETURNS TABLE (id text)
LANGUAGE plpgsql
AS $$
DECLARE
  learner_row public.learners%ROWTYPE;
  teacher_id uuid;
  new_id uuid := gen_random_uuid();
BEGIN
  SELECT l.* INTO learner_row
  FROM public.learners AS l
  JOIN public.learner_sessions AS s ON s.learner_id = l.id
  WHERE l.id = _learner_id AND s.session_token = _session_token
    AND s.expires_at::timestamptz > CURRENT_TIMESTAMP
  ORDER BY s.created_at DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Your session has expired. Please log in again.'; END IF;
  IF btrim(coalesce(_message, '')) = '' THEN RAISE EXCEPTION 'Message cannot be empty.'; END IF;

  SELECT s.class_teacher_id INTO teacher_id
  FROM public.streams AS s WHERE s.id = learner_row.current_stream_id;
  IF learner_row.current_stream_id IS NULL OR teacher_id IS NULL THEN
    RAISE EXCEPTION 'No class teacher is assigned yet.';
  END IF;

  INSERT INTO public.parent_teacher_messages
    (id, learner_id, teacher_id, stream_id, sender_type, message, is_read, created_at)
  VALUES (new_id, _learner_id, teacher_id, learner_row.current_stream_id, 'parent', _message, false, CURRENT_TIMESTAMP::text);
  RETURN QUERY SELECT new_id::text;
END;
$$;
