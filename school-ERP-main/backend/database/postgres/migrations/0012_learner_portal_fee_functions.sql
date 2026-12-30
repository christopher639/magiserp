CREATE OR REPLACE FUNCTION public.get_learner_fee_summary_by_session(p_session_token text)
RETURNS TABLE (
  balance numeric, total_charged numeric, total_discounts numeric,
  total_paid numeric, last_payment_date text
)
LANGUAGE sql STABLE
AS $$
  SELECT
    COALESCE((SELECT sum(balance_due) FROM public.student_invoices
      WHERE learner_id = s.learner_id AND status <> 'cancelled'), 0),
    COALESCE((SELECT sum(total_amount - COALESCE(discount_amount, 0)) FROM public.student_invoices
      WHERE learner_id = s.learner_id AND status <> 'cancelled'), 0),
    COALESCE((SELECT sum(discount_amount) FROM public.student_invoices
      WHERE learner_id = s.learner_id AND status <> 'cancelled'), 0),
    COALESCE((SELECT sum(amount_paid) FROM public.fee_transactions WHERE learner_id = s.learner_id), 0)
      + COALESCE((SELECT sum(amount_paid) FROM public.fee_payments WHERE learner_id = s.learner_id), 0),
    (SELECT max(payment_date) FROM (
      SELECT payment_date FROM public.fee_transactions WHERE learner_id = s.learner_id
      UNION ALL
      SELECT payment_date FROM public.fee_payments WHERE learner_id = s.learner_id
    ) AS payments)
  FROM public.learner_sessions AS s
  WHERE s.session_token = p_session_token AND s.expires_at::timestamptz > CURRENT_TIMESTAMP
  ORDER BY s.created_at DESC
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_learner_statement_by_session(p_session_token text)
RETURNS TABLE (
  id uuid, entry_date text, entry_type text, description text, reason text,
  academic_year text, term text, grade_name text, charge numeric, credit numeric,
  running_balance numeric
)
LANGUAGE sql STABLE
AS $$
  WITH learner AS (
    SELECT learner_id FROM public.learner_sessions
    WHERE session_token = p_session_token AND expires_at::timestamptz > CURRENT_TIMESTAMP
    ORDER BY created_at DESC LIMIT 1
  ),
  entries AS (
    SELECT inv.id, inv.issue_date AS entry_date, 'charge'::text AS entry_type,
      'Invoice ' || inv.invoice_number AS description, NULL::text AS reason,
      inv.academic_year, inv.term, inv.grade_id,
      (inv.total_amount - COALESCE(inv.discount_amount, 0))::numeric AS charge, 0::numeric AS credit
    FROM public.student_invoices AS inv JOIN learner AS l ON l.learner_id = inv.learner_id
    WHERE inv.status <> 'cancelled'
    UNION ALL
    SELECT inv.id, inv.issue_date, 'discount', 'Discount applied', inv.discount_reason,
      inv.academic_year, inv.term, inv.grade_id, 0::numeric, inv.discount_amount::numeric
    FROM public.student_invoices AS inv JOIN learner AS l ON l.learner_id = inv.learner_id
    WHERE inv.status <> 'cancelled' AND COALESCE(inv.discount_amount, 0) > 0
    UNION ALL
    SELECT t.id, t.payment_date, 'payment',
      'Payment ' || COALESCE(t.receipt_number, t.transaction_number), NULL::text,
      inv.academic_year, inv.term, inv.grade_id, 0::numeric, t.amount_paid::numeric
    FROM public.fee_transactions AS t JOIN learner AS l ON l.learner_id = t.learner_id
    LEFT JOIN public.student_invoices AS inv ON inv.id = t.invoice_id
    UNION ALL
    SELECT p.id, p.payment_date, 'payment', 'Payment ' || COALESCE(p.receipt_number, ''),
      NULL::text, fs.academic_year, fs.term, NULL::uuid, 0::numeric, p.amount_paid::numeric
    FROM public.fee_payments AS p JOIN learner AS l ON l.learner_id = p.learner_id
    LEFT JOIN public.fee_structures AS fs ON fs.id = p.fee_structure_id
  )
  SELECT e.id, e.entry_date, e.entry_type, e.description, e.reason,
    e.academic_year, e.term, g.name, e.charge, e.credit,
    sum(e.charge - e.credit) OVER (
      ORDER BY e.entry_date, e.entry_type DESC, e.id ROWS UNBOUNDED PRECEDING
    )
  FROM entries AS e
  LEFT JOIN public.grades AS g ON g.id = e.grade_id
  ORDER BY e.entry_date, e.entry_type DESC, e.id;
$$;
