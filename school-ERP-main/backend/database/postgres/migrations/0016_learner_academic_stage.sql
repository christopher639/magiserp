ALTER TABLE public.learners
  ADD COLUMN IF NOT EXISTS academic_stage text;

ALTER TABLE public.learners
  ADD CONSTRAINT learners_academic_stage_check
  CHECK (
    academic_stage IS NULL
    OR academic_stage IN ('Kindergarten', 'Primary Stage', 'Middle School', 'High School')
  );
