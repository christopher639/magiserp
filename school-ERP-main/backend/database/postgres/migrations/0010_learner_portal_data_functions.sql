CREATE OR REPLACE FUNCTION public.get_learner_performance_by_session(p_session_token text)
RETURNS TABLE (
  id uuid, learner_id uuid, learning_area_id uuid, learning_area_name text,
  learning_area_code text, grade_id uuid, grade_name text, grade_letter text,
  stream_id uuid, teacher_id uuid, academic_period_id uuid, academic_year text,
  term text, exam_type text, marks numeric, remarks text, created_at text, updated_at text
)
LANGUAGE sql STABLE
AS $$
  SELECT pr.id, pr.learner_id, pr.learning_area_id, la.name, la.code,
         pr.grade_id, g.name, pr.grade_letter, pr.stream_id, pr.teacher_id,
         pr.academic_period_id, pr.academic_year, pr.term, pr.exam_type,
         pr.marks, pr.remarks, pr.created_at, pr.updated_at
  FROM public.performance_records AS pr
  JOIN public.learning_areas AS la ON la.id = pr.learning_area_id
  LEFT JOIN public.grades AS g ON g.id = pr.grade_id
  WHERE EXISTS (
    SELECT 1 FROM public.learner_sessions AS s
    WHERE s.session_token = p_session_token
      AND s.learner_id = pr.learner_id
      AND s.expires_at::timestamptz > CURRENT_TIMESTAMP
  )
    AND pr.academic_year IS NOT NULL AND pr.term IS NOT NULL AND pr.exam_type IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.performance_releases AS r
      WHERE r.academic_year = pr.academic_year AND r.term = pr.term
        AND r.exam_type = pr.exam_type
        AND (r.grade_id IS NULL OR r.grade_id = pr.grade_id)
        AND (r.stream_id IS NULL OR r.stream_id = pr.stream_id)
    )
  ORDER BY pr.created_at DESC;
$$;

CREATE OR REPLACE FUNCTION public.get_learner_performance_positions_by_session(
  p_session_token text, p_grade_id uuid, p_term text, p_exam_type text DEFAULT NULL
)
RETURNS TABLE (metric text, learning_area_code text, rank_position bigint, total bigint, average double precision)
LANGUAGE sql STABLE
AS $$
  WITH session_learner AS (
    SELECT s.learner_id, l.current_stream_id
    FROM public.learner_sessions AS s
    JOIN public.learners AS l ON l.id = s.learner_id
    WHERE s.session_token = p_session_token AND s.expires_at::timestamptz > CURRENT_TIMESTAMP
    ORDER BY s.created_at DESC LIMIT 1
  ),
  released AS (
    SELECT pr.*
    FROM public.performance_records AS pr
    WHERE pr.grade_id = p_grade_id AND pr.term = p_term
      AND (p_exam_type IS NULL OR pr.exam_type = p_exam_type)
      AND pr.academic_year IS NOT NULL AND pr.exam_type IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.performance_releases AS r
        WHERE r.academic_year = pr.academic_year AND r.term = pr.term
          AND r.exam_type = pr.exam_type
          AND (r.grade_id IS NULL OR r.grade_id = pr.grade_id)
          AND (r.stream_id IS NULL OR r.stream_id = pr.stream_id)
      )
  ),
  learner_avg AS (
    SELECT learner_id, stream_id, avg(marks::double precision) AS avg_marks
    FROM released GROUP BY learner_id, stream_id
  ),
  grade_rank AS (
    SELECT learner_id, rank() OVER (ORDER BY avg_marks DESC) AS rnk, count(*) OVER () AS total
    FROM learner_avg
  ),
  stream_rank AS (
    SELECT learner_id, rank() OVER (ORDER BY avg_marks DESC) AS rnk, count(*) OVER () AS total
    FROM learner_avg WHERE stream_id = (SELECT current_stream_id FROM session_learner)
  ),
  area_stream AS (
    SELECT learning_area_id, learner_id, avg(marks::double precision) AS avg_marks
    FROM released WHERE stream_id = (SELECT current_stream_id FROM session_learner)
    GROUP BY learning_area_id, learner_id
  ),
  area_stream_rank AS (
    SELECT learning_area_id, learner_id, rank() OVER (PARTITION BY learning_area_id ORDER BY avg_marks DESC) AS rnk,
           count(*) OVER (PARTITION BY learning_area_id) AS total FROM area_stream
  ),
  area_grade AS (
    SELECT learning_area_id, learner_id, avg(marks::double precision) AS avg_marks
    FROM released GROUP BY learning_area_id, learner_id
  ),
  area_grade_rank AS (
    SELECT learning_area_id, learner_id, rank() OVER (PARTITION BY learning_area_id ORDER BY avg_marks DESC) AS rnk,
           count(*) OVER (PARTITION BY learning_area_id) AS total FROM area_grade
  ),
  class_avg AS (
    SELECT learning_area_id, avg(marks::double precision) AS avg_marks
    FROM released WHERE stream_id = (SELECT current_stream_id FROM session_learner)
    GROUP BY learning_area_id
  )
  SELECT 'grade_position', NULL::text, r.rnk, r.total, NULL::double precision
    FROM grade_rank AS r JOIN session_learner AS sl ON sl.learner_id = r.learner_id
  UNION ALL
  SELECT 'stream_position', NULL::text, r.rnk, r.total, NULL::double precision
    FROM stream_rank AS r JOIN session_learner AS sl ON sl.learner_id = r.learner_id
  UNION ALL
  SELECT 'area_position', la.code, r.rnk, r.total, NULL::double precision
    FROM area_stream_rank AS r JOIN session_learner AS sl ON sl.learner_id = r.learner_id
    JOIN public.learning_areas AS la ON la.id = r.learning_area_id
  UNION ALL
  SELECT 'area_position_grade', la.code, r.rnk, r.total, NULL::double precision
    FROM area_grade_rank AS r JOIN session_learner AS sl ON sl.learner_id = r.learner_id
    JOIN public.learning_areas AS la ON la.id = r.learning_area_id
  UNION ALL
  SELECT 'class_average', la.code, NULL::bigint, NULL::bigint, ca.avg_marks
    FROM class_avg AS ca JOIN public.learning_areas AS la ON la.id = ca.learning_area_id;
$$;

CREATE OR REPLACE FUNCTION public.get_messages_for_learner_session(p_session_token text)
RETURNS TABLE (id uuid, learner_id uuid, sender_id uuid, sender_type text, message text, is_read boolean, created_at text)
LANGUAGE sql STABLE
AS $$
  SELECT m.id, m.learner_id, m.sender_id, m.sender_type, m.message, m.is_read, m.created_at
  FROM public.messages AS m
  WHERE EXISTS (
    SELECT 1 FROM public.learner_sessions AS s
    WHERE s.session_token = p_session_token AND s.learner_id = m.learner_id
      AND s.expires_at::timestamptz > CURRENT_TIMESTAMP
  )
  ORDER BY m.created_at DESC;
$$;
