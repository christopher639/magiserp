ALTER TABLE public.user_roles
  ADD CONSTRAINT ck_user_roles_role
  CHECK (role IN ('admin', 'teacher', 'parent', 'student', 'learner', 'finance', 'visitor', 'developer'));

ALTER TABLE public.grades
  ADD CONSTRAINT ck_grades_grade_level
  CHECK (grade_level ~ '^[a-z0-9_]+$');

ALTER TABLE public.learners
  ADD CONSTRAINT ck_learners_gender
  CHECK (gender IN ('male', 'female', 'other'));

ALTER TABLE public.learners
  ADD CONSTRAINT ck_learners_boarding_status
  CHECK (boarding_status IN ('day_scholar', 'boarder'));

ALTER TABLE public.academic_periods
  ADD CONSTRAINT ck_academic_periods_term
  CHECK (term IN ('term_1', 'term_2', 'term_3'));

ALTER TABLE public.fee_structures
  ADD CONSTRAINT ck_fee_structures_term
  CHECK (term IN ('term_1', 'term_2', 'term_3'));

ALTER TABLE public.fee_payments
  ADD CONSTRAINT ck_fee_payments_status
  CHECK (status IN ('pending', 'partial', 'paid', 'overdue'));

ALTER TABLE public.fee_ledger_entries
  ADD CONSTRAINT ck_fee_ledger_entries_entry_type
  CHECK (entry_type IN ('charge', 'payment', 'discount', 'write_off', 'opening_balance', 'carry_forward', 'reversal'));
