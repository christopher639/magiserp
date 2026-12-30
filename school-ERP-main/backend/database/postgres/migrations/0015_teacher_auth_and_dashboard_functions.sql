CREATE OR REPLACE FUNCTION public.validate_teacher_credentials(_employee_number text, _id_number text)
RETURNS SETOF public.teachers
LANGUAGE sql STABLE
AS $$
  SELECT t.* FROM public.teachers AS t
  WHERE (
      lower(btrim(coalesce(t.employee_number, ''))) = lower(btrim(coalesce(_employee_number, '')))
      OR lower(btrim(coalesce(t.tsc_number, ''))) = lower(btrim(coalesce(_employee_number, '')))
    )
    AND lower(btrim(coalesce(t.id_number, ''))) = lower(btrim(coalesce(_id_number, '')))
    AND (t.status IS NULL OR lower(btrim(t.status)) = 'active')
  ORDER BY t.id LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.delete_teacher_session(p_session_token text)
RETURNS void
LANGUAGE sql
AS $$ DELETE FROM public.teacher_sessions WHERE session_token = p_session_token; $$;

CREATE OR REPLACE FUNCTION public.get_teacher_dashboard_data(p_session_token text)
RETURNS TABLE (learning_areas text, performance text)
LANGUAGE sql STABLE
AS $$
  WITH teacher AS (
    SELECT teacher_id FROM public.teacher_sessions
    WHERE session_token = p_session_token AND expires_at::timestamptz > CURRENT_TIMESTAMP
    ORDER BY created_at DESC LIMIT 1
  ),
  areas AS (
    SELECT la.id, la.name, la.code, la.teacher_id
    FROM public.learning_areas AS la CROSS JOIN teacher AS t
    WHERE la.teacher_id = t.teacher_id OR EXISTS (
      SELECT 1 FROM public.learning_area_teachers AS lat
      WHERE lat.teacher_id = t.teacher_id AND lat.learning_area_id = la.id
    )
  ),
  records AS (
    SELECT pr.id, pr.learner_id, pr.learning_area_id, pr.grade_id, pr.stream_id,
      pr.academic_year, pr.term, pr.exam_type, pr.marks, pr.created_at, pr.updated_at,
      la.name AS learning_area_name, la.code AS learning_area_code,
      g.name AS grade_name, s.name AS stream_name
    FROM public.performance_records AS pr
    JOIN teacher AS t ON true
    JOIN public.learning_areas AS la ON la.id = pr.learning_area_id
    LEFT JOIN public.grades AS g ON g.id = pr.grade_id
    LEFT JOIN public.streams AS s ON s.id = pr.stream_id
    WHERE pr.teacher_id = t.teacher_id OR la.teacher_id = t.teacher_id
      OR EXISTS (SELECT 1 FROM public.learning_area_teachers AS lat
        WHERE lat.teacher_id = t.teacher_id AND lat.learning_area_id = pr.learning_area_id)
  )
  SELECT COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.name)::text FROM areas AS a), '[]'),
         COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.created_at DESC)::text FROM records AS r), '[]');
$$;
