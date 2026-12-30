CREATE OR REPLACE FUNCTION public.save_marks_for_teacher_session(
  p_session_token text, p_grade_id uuid, p_stream_id uuid, p_learning_area_id uuid,
  p_academic_year text, p_term text, p_exam_type text, p_academic_period_id uuid DEFAULT NULL,
  p_scores text DEFAULT NULL, p_delete_learner_ids text DEFAULT '[]'
)
RETURNS TABLE (saved integer, deleted integer)
LANGUAGE plpgsql
AS $$
DECLARE
  v_teacher_id uuid;
  max_marks numeric(18,2);
  scores_json jsonb;
  deletes_json jsonb;
  score_count integer;
  deleted_count integer;
BEGIN
  SELECT ts.teacher_id INTO v_teacher_id
  FROM public.teacher_sessions AS ts
  WHERE ts.session_token = p_session_token AND ts.expires_at::timestamptz > CURRENT_TIMESTAMP
  ORDER BY ts.created_at DESC LIMIT 1;
  IF v_teacher_id IS NULL THEN RAISE EXCEPTION 'Your teacher session has expired. Please sign in again.'; END IF;
  IF p_grade_id IS NULL OR p_stream_id IS NULL OR p_learning_area_id IS NULL THEN
    RAISE EXCEPTION 'Select a grade, stream, and learning area before saving marks.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.streams WHERE id = p_stream_id AND grade_id = p_grade_id) THEN
    RAISE EXCEPTION 'The selected stream does not belong to this grade.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.learning_areas AS la WHERE la.id = p_learning_area_id
      AND (la.teacher_id = v_teacher_id OR EXISTS (
        SELECT 1 FROM public.learning_area_teachers AS lat
        WHERE lat.teacher_id = v_teacher_id AND lat.learning_area_id = la.id
      ))
  ) THEN RAISE EXCEPTION 'You are not assigned to this learning area.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.grade_learning_areas
    WHERE grade_id = p_grade_id AND learning_area_id = p_learning_area_id) THEN
    RAISE EXCEPTION 'This learning area is not registered for the selected grade.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.exam_locks
    WHERE academic_year = p_academic_year AND term = p_term AND exam_type = p_exam_type) THEN
    RAISE EXCEPTION 'This exam is locked. Marks cannot be changed.';
  END IF;

  SELECT et.max_marks INTO max_marks FROM public.exam_types AS et
  WHERE et.name = p_exam_type AND (et.is_active = true OR et.is_active IS NULL)
  ORDER BY et.id LIMIT 1;
  IF max_marks IS NULL THEN RAISE EXCEPTION 'The selected exam type is not active.'; END IF;
  BEGIN
    scores_json := p_scores::jsonb;
    deletes_json := coalesce(p_delete_learner_ids, '[]')::jsonb;
  EXCEPTION WHEN others THEN
    RAISE EXCEPTION 'The marks payload is invalid.';
  END;
  IF jsonb_typeof(scores_json) <> 'array' OR jsonb_typeof(deletes_json) <> 'array' THEN
    RAISE EXCEPTION 'The marks payload is invalid.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(scores_json) AS x(learner_id uuid, marks numeric)
    WHERE learner_id IS NULL OR marks IS NULL OR marks < 0 OR marks > max_marks
  ) THEN
    RAISE EXCEPTION 'Every score must have a learner and be between zero and the exam maximum.';
  END IF;
  SELECT count(*) INTO score_count FROM jsonb_to_recordset(scores_json) AS x(learner_id uuid, marks numeric);
  IF score_count <> (SELECT count(DISTINCT learner_id)
    FROM jsonb_to_recordset(scores_json) AS x(learner_id uuid, marks numeric)) THEN
    RAISE EXCEPTION 'The marks payload contains duplicate learners.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(scores_json) AS x(learner_id uuid, marks numeric)
    LEFT JOIN public.learners AS l ON l.id = x.learner_id
    WHERE l.id IS NULL OR l.current_grade_id IS DISTINCT FROM p_grade_id
      OR l.current_stream_id IS DISTINCT FROM p_stream_id
      OR lower(btrim(coalesce(l.status, 'active'))) IN ('inactive', 'graduated', 'transferred')
  ) THEN
    RAISE EXCEPTION 'Marks can only be saved for active learners in the selected stream.';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements_text(deletes_json) AS d(value)
    WHERE d.value !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') THEN
    RAISE EXCEPTION 'The marks payload is invalid.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(
    concat_ws(':', p_grade_id, p_stream_id, p_learning_area_id, p_academic_year, p_term, p_exam_type), 0
  ));

  UPDATE public.performance_records AS pr
  SET marks = x.marks,
      grade_letter = CASE WHEN x.marks >= 80 THEN 'E.E'
                          WHEN x.marks >= 50 THEN 'M.E'
                          WHEN x.marks >= 30 THEN 'A.E' ELSE 'B.E' END,
      teacher_id = v_teacher_id,
      academic_period_id = p_academic_period_id,
      updated_at = CURRENT_TIMESTAMP::text
  FROM jsonb_to_recordset(scores_json) AS x(learner_id uuid, marks numeric)
  WHERE pr.learner_id = x.learner_id AND pr.grade_id = p_grade_id
    AND pr.stream_id = p_stream_id AND pr.learning_area_id = p_learning_area_id
    AND pr.academic_year = p_academic_year AND pr.term = p_term AND pr.exam_type = p_exam_type;

  INSERT INTO public.performance_records (
    learner_id, grade_id, stream_id, learning_area_id, academic_year, term, exam_type,
    marks, grade_letter, teacher_id, academic_period_id
  )
  SELECT x.learner_id, p_grade_id, p_stream_id, p_learning_area_id, p_academic_year,
    p_term, p_exam_type, x.marks,
    CASE WHEN x.marks >= 80 THEN 'E.E' WHEN x.marks >= 50 THEN 'M.E'
         WHEN x.marks >= 30 THEN 'A.E' ELSE 'B.E' END,
    v_teacher_id, p_academic_period_id
  FROM jsonb_to_recordset(scores_json) AS x(learner_id uuid, marks numeric)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.performance_records AS pr
    WHERE pr.learner_id = x.learner_id AND pr.grade_id = p_grade_id
      AND pr.stream_id = p_stream_id AND pr.learning_area_id = p_learning_area_id
      AND pr.academic_year = p_academic_year AND pr.term = p_term AND pr.exam_type = p_exam_type
  );

  DELETE FROM public.performance_records AS pr
  USING jsonb_array_elements_text(deletes_json) AS d(value)
  WHERE pr.learner_id = d.value::uuid AND pr.grade_id = p_grade_id
    AND pr.stream_id = p_stream_id AND pr.learning_area_id = p_learning_area_id
    AND pr.academic_year = p_academic_year AND pr.term = p_term AND pr.exam_type = p_exam_type;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN QUERY SELECT score_count, deleted_count;
END;
$$;
