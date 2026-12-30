CREATE SEQUENCE public.employee_number_sequence AS bigint START WITH 1001 INCREMENT BY 1;

CREATE OR REPLACE FUNCTION public.backend_health()
RETURNS TABLE (connected boolean, database_name text, checked_at timestamptz)
LANGUAGE sql STABLE
AS $$
  SELECT true, current_database(), clock_timestamp();
$$;

CREATE OR REPLACE FUNCTION public.generate_admission_number()
RETURNS TABLE (value text)
LANGUAGE plpgsql
AS $$
DECLARE
  current_year text := to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YY');
  next_number bigint;
BEGIN
  PERFORM pg_advisory_xact_lock(1948210438);
  SELECT COALESCE(MAX(substring(admission_number FROM 3)::bigint), 0) + 1
  INTO next_number
  FROM public.learners
  WHERE admission_number LIKE current_year || '%'
    AND substring(admission_number FROM 3) ~ '^[0-9]+$';
  RETURN QUERY SELECT current_year || lpad(next_number::text, 5, '0');
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_employee_number()
RETURNS TABLE (value text)
LANGUAGE sql VOLATILE
AS $$
  SELECT 'EMP' || to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YY')
    || lpad(nextval('public.employee_number_sequence')::text, 4, '0');
$$;

CREATE OR REPLACE FUNCTION public.generate_application_number()
RETURNS TABLE (value text)
LANGUAGE plpgsql
AS $$
DECLARE
  current_year text := to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY');
  next_number bigint;
BEGIN
  PERFORM pg_advisory_xact_lock(1948210439);
  SELECT COALESCE(MAX(split_part(application_number, '-', 3)::bigint), 0) + 1
  INTO next_number
  FROM public.applications
  WHERE application_number LIKE 'APP-' || current_year || '-%'
    AND split_part(application_number, '-', 3) ~ '^[0-9]+$';
  RETURN QUERY SELECT 'APP-' || current_year || '-' || lpad(next_number::text, 5, '0');
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_transaction_number()
RETURNS TABLE (value text)
LANGUAGE plpgsql
AS $$
DECLARE
  current_year text := to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY');
  next_number bigint;
BEGIN
  PERFORM pg_advisory_xact_lock(1948210440);
  SELECT COALESCE(MAX(split_part(transaction_number, '-', 3)::bigint), 0) + 1
  INTO next_number
  FROM public.fee_transactions
  WHERE transaction_number LIKE 'TXN-' || current_year || '-%'
    AND split_part(transaction_number, '-', 3) ~ '^[0-9]+$';
  RETURN QUERY SELECT 'TXN-' || current_year || '-' || lpad(next_number::text, 6, '0');
END;
$$;

CREATE OR REPLACE FUNCTION public.get_active_learner_count()
RETURNS TABLE (value bigint)
LANGUAGE sql STABLE
AS $$ SELECT count(*) FROM public.learners WHERE status = 'active'; $$;

CREATE OR REPLACE FUNCTION public.get_unique_visitor_count()
RETURNS TABLE (value bigint)
LANGUAGE sql STABLE
AS $$ SELECT count(DISTINCT visitor_id) FROM public.page_visits WHERE page_path = '/'; $$;

CREATE OR REPLACE FUNCTION public.has_role(p_user_id uuid, p_role text)
RETURNS boolean
LANGUAGE sql STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE public.user_roles.user_id = p_user_id
      AND (public.user_roles.role = p_role
        OR (p_role = 'admin' AND public.user_roles.role = 'developer'))
  );
$$;

CREATE OR REPLACE FUNCTION public.assign_user_role(p_user_id uuid, p_role text)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  DELETE FROM public.user_roles WHERE user_id = p_user_id;
  INSERT INTO public.user_roles (user_id, role) VALUES (p_user_id, p_role);
END;
$$;
