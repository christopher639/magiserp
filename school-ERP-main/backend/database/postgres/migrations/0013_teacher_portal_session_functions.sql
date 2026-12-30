CREATE OR REPLACE FUNCTION public.login_teacher_with_session(
  p_employee_number text, p_id_number text, p_session_token text, p_expires_at text
)
RETURNS TABLE (
  created_at text, department_id uuid, email text, employee_number text, first_name text,
  hired_date text, id uuid, id_number text, last_name text, phone text, photo_url text,
  salary numeric, specialization text, status text, tsc_number text, updated_at text,
  user_id uuid, expires_at text
)
LANGUAGE plpgsql
AS $$
DECLARE
  teacher_id uuid;
BEGIN
  SELECT t.id INTO teacher_id
  FROM public.teachers AS t
  WHERE (
      lower(btrim(coalesce(t.employee_number, ''))) = lower(btrim(coalesce(p_employee_number, '')))
      OR lower(btrim(coalesce(t.tsc_number, ''))) = lower(btrim(coalesce(p_employee_number, '')))
    )
    AND btrim(coalesce(t.id_number, '')) = btrim(coalesce(p_id_number, ''))
    AND (t.status IS NULL OR lower(btrim(t.status)) = 'active')
  ORDER BY t.id LIMIT 1;
  IF teacher_id IS NULL THEN RETURN; END IF;

  INSERT INTO public.teacher_sessions (teacher_id, session_token, expires_at, last_accessed)
  VALUES (teacher_id, p_session_token, p_expires_at, CURRENT_TIMESTAMP::text);
  RETURN QUERY SELECT t.*, p_expires_at FROM public.teachers AS t WHERE t.id = teacher_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_teacher_session(p_session_token text)
RETURNS TABLE (teacher jsonb, expires_at text)
LANGUAGE sql STABLE
AS $$
  SELECT to_jsonb(t), s.expires_at
  FROM public.teacher_sessions AS s
  JOIN public.teachers AS t ON t.id = s.teacher_id
  WHERE s.session_token = p_session_token AND s.expires_at::timestamptz > CURRENT_TIMESTAMP
  ORDER BY s.created_at DESC LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_active_learners_for_teacher_session(
  p_session_token text, p_grade_id uuid, p_stream_id uuid
)
RETURNS SETOF public.learners
LANGUAGE plpgsql
AS $$
DECLARE
  v_teacher_id uuid;
BEGIN
  SELECT ts.teacher_id INTO v_teacher_id FROM public.teacher_sessions AS ts
  WHERE ts.session_token = p_session_token AND ts.expires_at::timestamptz > CURRENT_TIMESTAMP
  ORDER BY ts.created_at DESC LIMIT 1;
  IF v_teacher_id IS NULL THEN RAISE EXCEPTION 'Your teacher session has expired. Please sign in again.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.streams WHERE id = p_stream_id AND grade_id = p_grade_id) THEN
    RAISE EXCEPTION 'The selected stream does not belong to this grade.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.streams
      WHERE id = p_stream_id AND grade_id = p_grade_id AND class_teacher_id = v_teacher_id)
    AND NOT EXISTS (
      SELECT 1 FROM public.learning_areas AS la
      JOIN public.grade_learning_areas AS gla ON gla.learning_area_id = la.id AND gla.grade_id = p_grade_id
      LEFT JOIN public.learning_area_teachers AS lat ON lat.learning_area_id = la.id AND lat.teacher_id = v_teacher_id
      WHERE la.teacher_id = v_teacher_id OR lat.teacher_id IS NOT NULL
    ) THEN
    RAISE EXCEPTION 'You are not assigned to this grade or stream.';
  END IF;
  RETURN QUERY SELECT l.* FROM public.learners AS l
  WHERE l.current_grade_id = p_grade_id AND l.current_stream_id = p_stream_id
    AND (l.status IS NULL OR lower(btrim(l.status)) NOT IN ('inactive', 'graduated', 'transferred'))
  ORDER BY l.last_name, l.first_name;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_class_performance_for_teacher_session(
  p_session_token text, p_grade_id uuid DEFAULT NULL, p_stream_id uuid DEFAULT NULL,
  p_academic_year text DEFAULT NULL, p_term text DEFAULT NULL, p_exam_type text DEFAULT NULL
)
RETURNS TABLE (
  id uuid, learner_id uuid, learning_area_id uuid, "learning_area.id" uuid,
  "learning_area.name" text, grade_id uuid, stream_id uuid, academic_year text,
  term text, exam_type text, marks numeric, grade_letter text
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_teacher_id uuid;
BEGIN
  SELECT ts.teacher_id INTO v_teacher_id FROM public.teacher_sessions AS ts
  WHERE ts.session_token = p_session_token AND ts.expires_at::timestamptz > CURRENT_TIMESTAMP
  ORDER BY ts.created_at DESC LIMIT 1;
  IF v_teacher_id IS NULL THEN RAISE EXCEPTION 'Your teacher session has expired. Please sign in again.'; END IF;

  RETURN QUERY
  SELECT pr.id, pr.learner_id, pr.learning_area_id, pr.learning_area_id,
    la.name, pr.grade_id, pr.stream_id, pr.academic_year, pr.term,
    pr.exam_type, pr.marks, pr.grade_letter
  FROM public.performance_records AS pr
  JOIN public.learning_areas AS la ON la.id = pr.learning_area_id
  WHERE (p_grade_id IS NULL OR pr.grade_id = p_grade_id)
    AND (p_stream_id IS NULL OR pr.stream_id = p_stream_id)
    AND (p_academic_year IS NULL OR pr.academic_year = p_academic_year)
    AND (p_term IS NULL OR pr.term = p_term)
    AND (p_exam_type IS NULL OR pr.exam_type = p_exam_type)
    AND (pr.teacher_id = v_teacher_id OR la.teacher_id = v_teacher_id
      OR EXISTS (SELECT 1 FROM public.learning_area_teachers AS lat
        WHERE lat.teacher_id = v_teacher_id AND lat.learning_area_id = pr.learning_area_id))
  ORDER BY pr.created_at DESC;
END;
$$;
