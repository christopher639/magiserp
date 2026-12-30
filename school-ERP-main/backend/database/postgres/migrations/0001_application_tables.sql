-- Core PostgreSQL application schema.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.academic_periods (
    academic_year text NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    end_date text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    is_current boolean NULL DEFAULT false,
    start_date text NOT NULL,
    term text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_academic_periods PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.academic_years (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    is_active boolean NOT NULL DEFAULT false,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    year text NOT NULL,
    CONSTRAINT PK_academic_years PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.activity_logs (
    action text NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    details text NULL,
    entity_id uuid NULL,
    entity_name text NULL,
    entity_type text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    user_id uuid NULL,
    user_name text NULL,
    user_role text NULL,
    CONSTRAINT PK_activity_logs PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.admission_number_settings (
    created_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    current_number decimal(18, 2) NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    padding decimal(18, 2) NOT NULL,
    prefix text NULL,
    updated_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_admission_number_settings PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.alumni (
    created_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    final_grade_id uuid NULL,
    final_stream_id uuid NULL,
    graduation_date text NOT NULL,
    graduation_year text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    learner_id uuid NOT NULL,
    notes text NULL,
    updated_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_alumni PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.appearance_settings (
    app_theme text NULL,
    card_style text NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    hero_gradient text NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    page_background text NULL,
    primary_color text NOT NULL,
    sidebar_style text NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_appearance_settings PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.application_settings (
    applications_open boolean NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    fee_amount decimal(18, 2) NOT NULL,
    fee_enabled boolean NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    interview_date text NULL,
    interview_enabled boolean NOT NULL,
    interview_fee decimal(18, 2) NULL,
    interview_fee_note text NULL,
    interview_location text NULL,
    interview_requirements text NULL,
    interview_time text NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_application_settings PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.applications (
    allergies text NULL,
    application_number text NOT NULL,
    applying_for_grade_id uuid NULL,
    applying_for_grade_name text NOT NULL,
    birth_certificate_number text NULL,
    blood_type text NULL,
    boarding_status text NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    date_of_birth text NOT NULL,
    emergency_contact text NULL,
    emergency_phone text NULL,
    fee_amount decimal(18, 2) NULL,
    fee_paid boolean NOT NULL,
    first_name text NOT NULL,
    gender text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    last_name text NOT NULL,
    medical_info text NULL,
    parent_address text NULL,
    parent_email text NOT NULL,
    parent_first_name text NOT NULL,
    parent_last_name text NOT NULL,
    parent_occupation text NULL,
    parent_phone text NOT NULL,
    parent_relationship text NULL,
    payment_reference text NULL,
    previous_grade text NULL,
    previous_school text NULL,
    rejection_reason text NULL,
    religion text NULL,
    residence text NULL,
    review_notes text NULL,
    reviewed_at text NULL,
    reviewed_by text NULL,
    status text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_applications PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.assignment_submissions (
    assignment_id uuid NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    feedback text NULL,
    file_url text NULL,
    graded_at text NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    learner_id uuid NOT NULL,
    marks_obtained decimal(18, 2) NULL,
    status text NOT NULL,
    submission_text text NULL,
    submitted_at text NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_assignment_submissions PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.assignments (
    academic_year text NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    description text NULL,
    due_date text NOT NULL,
    file_url text NULL,
    grade_id uuid NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    learning_area_id uuid NOT NULL,
    stream_id uuid NULL,
    teacher_id uuid NOT NULL,
    term text NOT NULL,
    title text NOT NULL,
    total_marks decimal(18, 2) NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_assignments PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.attendance (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    date text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    learner_id uuid NOT NULL,
    notes text NULL,
    recorded_by text NULL,
    status text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_attendance PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.blog_likes (
    blog_id uuid NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    visitor_id uuid NOT NULL,
    CONSTRAINT PK_blog_likes PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.blogs (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    description text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    image_url text NULL,
    is_published boolean NULL DEFAULT false,
    likes_count decimal(18, 2) NOT NULL,
    title text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_blogs PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.bug_reports (
    created_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    description text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    reported_by text NULL,
    reported_by_name text NULL,
    severity text NULL,
    status text NULL,
    title text NOT NULL,
    updated_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_bug_reports PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.bulk_messages (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    failed_count decimal(18, 2) NULL,
    failure_details text NULL,
    grade_id uuid NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    message text NOT NULL,
    message_type text NOT NULL,
    recipient_type text NOT NULL,
    sender_id uuid NOT NULL,
    sent_at text NULL,
    sent_count decimal(18, 2) NULL,
    status text NULL,
    stream_id uuid NULL,
    subject text NULL,
    CONSTRAINT PK_bulk_messages PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.contact_message_replies (
    contact_message_id uuid NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    replied_by text NOT NULL,
    replied_by_name text NULL,
    reply_message text NOT NULL,
    CONSTRAINT PK_contact_message_replies PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.contact_messages (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    email text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    is_read boolean NULL DEFAULT false,
    message text NOT NULL,
    name text NOT NULL,
    phone text NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_contact_messages PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.departments (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    description text NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    name text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_departments PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.discount_settings (
    created_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    discount_type text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    is_enabled boolean NULL DEFAULT false,
    percentage decimal(18, 2) NOT NULL,
    updated_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_discount_settings PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.event_reminder_logs (
    audience text NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    days_before decimal(18, 2) NOT NULL,
    event_id uuid NOT NULL,
    failed_count decimal(18, 2) NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    recipients_count decimal(18, 2) NOT NULL,
    sent_count decimal(18, 2) NOT NULL,
    CONSTRAINT PK_event_reminder_logs PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.exam_locks (
    academic_year text NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    exam_type text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    locked_at text NOT NULL,
    locked_by text NOT NULL,
    notes text NULL,
    term text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_exam_locks PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.exam_types (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    description text NULL,
    display_order decimal(18, 2) NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    is_active boolean NULL DEFAULT false,
    max_marks decimal(18, 2) NOT NULL,
    name text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_exam_types PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.fee_audit_log (
    action_type text NOT NULL,
    created_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    entity_id uuid NOT NULL,
    entity_type text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    ip_address text NULL,
    learner_id uuid NULL,
    new_values text NULL,
    old_values text NULL,
    performed_by text NOT NULL,
    reason text NULL,
    CONSTRAINT PK_fee_audit_log PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.fee_balances (
    academic_year text NOT NULL,
    amount_paid decimal(18, 2) NOT NULL,
    balance decimal(18, 2) NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    grade_id uuid NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    learner_id uuid NOT NULL,
    term text NOT NULL,
    total_fees decimal(18, 2) NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_fee_balances PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.fee_categories (
    created_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    description text NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    name text NOT NULL,
    updated_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_fee_categories PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.fee_ledger_entries (
    academic_year text NULL,
    amount decimal(18, 2) NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    created_by text NULL,
    description text NOT NULL,
    entry_date text NOT NULL,
    entry_type text NOT NULL,
    grade_id uuid NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    invoice_id uuid NULL,
    learner_id uuid NOT NULL,
    reason text NULL,
    source text NOT NULL,
    source_id uuid NULL,
    term text NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_fee_ledger_entries PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.fee_payments (
    amount_paid decimal(18, 2) NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    fee_structure_id uuid NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    learner_id uuid NOT NULL,
    notes text NULL,
    payment_date text NOT NULL,
    payment_method text NULL,
    receipt_number text NULL,
    status text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_fee_payments PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.fee_reminder_settings (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    grade_id uuid NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    include_current_term boolean NOT NULL,
    include_previous_balance boolean NOT NULL,
    interval_days decimal(18, 2) NOT NULL,
    is_enabled boolean NOT NULL DEFAULT false,
    last_run_at text NULL,
    next_run_at text NULL,
    scope text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_fee_reminder_settings PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.fee_structure_items (
    amount decimal(18, 2) NOT NULL,
    created_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    description text NULL,
    display_order decimal(18, 2) NULL,
    fee_structure_id uuid NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    is_optional boolean NOT NULL DEFAULT false,
    item_name text NOT NULL,
    updated_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_fee_structure_items PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.fee_structures (
    academic_year text NOT NULL,
    amount decimal(18, 2) NOT NULL,
    boarding_status text NULL,
    category_id uuid NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    description text NULL,
    grade_id uuid NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    term text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_fee_structures PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.fee_transactions (
    amount_paid decimal(18, 2) NOT NULL,
    created_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    invoice_id uuid NOT NULL,
    learner_id uuid NOT NULL,
    notes text NULL,
    payment_date text NOT NULL,
    payment_method text NOT NULL,
    receipt_issued boolean NULL,
    receipt_number text NULL,
    recorded_by text NOT NULL,
    reference_number text NULL,
    transaction_number text NOT NULL,
    updated_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_fee_transactions PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.formula_exam_weights (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    exam_type_id uuid NOT NULL,
    formula_id uuid NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    weight decimal(18, 2) NOT NULL,
    CONSTRAINT PK_formula_exam_weights PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.gallery_images (
    category text NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    description text NULL,
    display_order decimal(18, 2) NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    image_url text NULL,
    is_hero_featured boolean NOT NULL DEFAULT false,
    is_published boolean NULL DEFAULT false,
    media_type text NOT NULL,
    title text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    video_url text NULL,
    CONSTRAINT PK_gallery_images PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.grade_learning_areas (
    academic_year text NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    grade_id uuid NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    is_mandatory boolean NULL DEFAULT false,
    learning_area_id uuid NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_grade_learning_areas PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.grades (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    description text NULL,
    grade_level text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    is_last_grade boolean NULL DEFAULT false,
    name text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_grades PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.grading_scales (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    description text NULL,
    display_order decimal(18, 2) NULL,
    grade_name text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    max_percentage decimal(18, 2) NOT NULL,
    min_percentage decimal(18, 2) NOT NULL,
    points decimal(18, 2) NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_grading_scales PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.hero_backgrounds (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    display_order decimal(18, 2) NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    image_url text NOT NULL,
    is_active boolean NULL DEFAULT false,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_hero_backgrounds PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.houses (
    color text NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    description text NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    name text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_houses PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.invoice_line_items (
    amount decimal(18, 2) NOT NULL,
    created_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    description text NULL,
    display_order decimal(18, 2) NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    invoice_id uuid NOT NULL,
    is_optional boolean NOT NULL DEFAULT false,
    item_name text NOT NULL,
    CONSTRAINT PK_invoice_line_items PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.learner_discounts (
    applies_to_term text NULL,
    applies_to_year text NULL,
    created_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    created_by text NULL,
    discount_percentage decimal(18, 2) NOT NULL,
    discount_reason text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    is_active boolean NULL DEFAULT false,
    learner_id uuid NOT NULL,
    updated_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_learner_discounts PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.learner_learning_areas (
    academic_year text NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    grade_id uuid NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    is_optional boolean NULL DEFAULT false,
    learner_id uuid NOT NULL,
    learning_area_id uuid NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_learner_learning_areas PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.learner_other_payments (
    academic_year text NOT NULL,
    category_id uuid NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    custom_amount decimal(18, 2) NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    learner_id uuid NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_learner_other_payments PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.learner_sessions (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    expires_at text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    last_accessed text NOT NULL,
    learner_id uuid NOT NULL,
    session_token text NOT NULL,
    CONSTRAINT PK_learner_sessions PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.learners (
    admission_number text NOT NULL,
    allergies text NULL,
    assessment_number text NULL,
    birth_certificate_number text NULL,
    blood_type text NULL,
    boarding_status text NOT NULL,
    book_fees_amount decimal(18, 2) NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    current_grade_id uuid NULL,
    current_stream_id uuid NULL,
    date_of_birth text NOT NULL,
    emergency_contact text NULL,
    emergency_phone text NULL,
    enrollment_date text NOT NULL,
    first_name text NOT NULL,
    gender text NOT NULL,
    has_book_fees boolean NULL,
    has_transport boolean NULL,
    house_id uuid NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    is_staff_child boolean NULL DEFAULT false,
    last_name text NOT NULL,
    medical_info text NULL,
    parent_id uuid NULL,
    photo_url text NULL,
    pickup_point text NULL,
    previous_grade text NULL,
    previous_school text NULL,
    reason_for_transfer text NULL,
    religion text NULL,
    status text NULL,
    status_changed_at text NULL,
    transport_fee_amount decimal(18, 2) NULL,
    transport_mode text NULL,
    transport_route_id uuid NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    user_id uuid NULL,
    CONSTRAINT PK_learners PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.learning_area_teachers (
    created_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    is_primary boolean NULL DEFAULT false,
    learning_area_id uuid NOT NULL,
    teacher_id uuid NOT NULL,
    CONSTRAINT PK_learning_area_teachers PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.learning_areas (
    code text NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    description text NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    name text NOT NULL,
    teacher_id uuid NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_learning_areas PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.learning_materials (
    content text NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    grade_id uuid NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    is_published boolean NOT NULL DEFAULT false,
    learning_area_id uuid NOT NULL,
    material_type text NOT NULL,
    stream_id uuid NULL,
    summary text NULL,
    teacher_id uuid NOT NULL,
    title text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_learning_materials PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.messages (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    is_read boolean NOT NULL DEFAULT false,
    learner_id uuid NOT NULL,
    message text NOT NULL,
    sender_id uuid NOT NULL,
    sender_type text NOT NULL,
    CONSTRAINT PK_messages PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.mpesa_transactions (
    account_reference text NOT NULL,
    amount decimal(18, 2) NOT NULL,
    checkout_request_id uuid NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    invoice_id uuid NULL,
    learner_id uuid NULL,
    merchant_request_id uuid NULL,
    mpesa_receipt_number text NULL,
    payer_name text NULL,
    phone_number text NOT NULL,
    result_code decimal(18, 2) NULL,
    result_desc text NULL,
    status text NOT NULL,
    transaction_date text NULL,
    transaction_id uuid NULL,
    transaction_type text NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_mpesa_transactions PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.non_teaching_staff (
    address text NULL,
    created_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    department text NULL,
    email text NOT NULL,
    emergency_contact text NULL,
    emergency_phone text NULL,
    employee_number text NULL,
    first_name text NOT NULL,
    hired_date text NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    id_number text NULL,
    job_title text NOT NULL,
    last_name text NOT NULL,
    phone text NULL,
    photo_url text NULL,
    salary decimal(18, 2) NULL,
    status text NULL,
    updated_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    user_id uuid NULL,
    CONSTRAINT PK_non_teaching_staff PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.notifications (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    entity_id uuid NULL,
    entity_type text NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    is_read boolean NOT NULL DEFAULT false,
    message text NOT NULL,
    title text NOT NULL,
    type text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    user_id uuid NOT NULL,
    CONSTRAINT PK_notifications PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.other_payment_categories (
    amount decimal(18, 2) NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    description text NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    is_active boolean NOT NULL DEFAULT false,
    is_per_term boolean NOT NULL DEFAULT false,
    name text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_other_payment_categories PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.other_payment_category_grades (
    amount decimal(18, 2) NOT NULL,
    category_id uuid NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    grade_id uuid NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_other_payment_category_grades PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.other_payments (
    amount decimal(18, 2) NOT NULL,
    created_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    learner_id uuid NOT NULL,
    notes text NULL,
    payment_date text NOT NULL,
    payment_method text NOT NULL,
    payment_type text NOT NULL,
    recorded_by text NULL,
    reference_number text NULL,
    transaction_number text NOT NULL,
    updated_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_other_payments PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.page_visits (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    page_path text NOT NULL,
    user_agent text NULL,
    visit_date text NOT NULL,
    visitor_id uuid NOT NULL,
    CONSTRAINT PK_page_visits PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.parent_sessions (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    expires_at text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    last_accessed text NOT NULL,
    learner_id uuid NOT NULL,
    session_token text NOT NULL,
    CONSTRAINT PK_parent_sessions PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.parent_teacher_messages (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    is_read boolean NOT NULL DEFAULT false,
    learner_id uuid NOT NULL,
    message text NOT NULL,
    sender_type text NOT NULL,
    stream_id uuid NOT NULL,
    teacher_id uuid NOT NULL,
    CONSTRAINT PK_parent_teacher_messages PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.parents (
    address text NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    email text NULL,
    first_name text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    last_name text NOT NULL,
    occupation text NULL,
    phone text NOT NULL,
    relationship text NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    user_id uuid NULL,
    CONSTRAINT PK_parents PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.password_reset_challenges (
    attempts decimal(18, 2) NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    expires_at text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    otp_hash text NOT NULL,
    used_at text NULL,
    user_id uuid NOT NULL,
    user_type text NOT NULL,
    CONSTRAINT PK_password_reset_challenges PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.performance_formulas (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    description text NULL,
    formula_type text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    is_active boolean NOT NULL DEFAULT false,
    name text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_performance_formulas PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.performance_records (
    academic_period_id uuid NULL,
    academic_year text NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    exam_type text NULL,
    grade_id uuid NOT NULL,
    grade_letter text NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    learner_id uuid NOT NULL,
    learning_area_id uuid NOT NULL,
    marks decimal(18, 2) NOT NULL,
    remarks text NULL,
    stream_id uuid NULL,
    teacher_id uuid NULL,
    term text NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_performance_records PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.performance_releases (
    academic_year text NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    exam_type text NOT NULL,
    grade_id uuid NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    released_at text NOT NULL,
    released_by text NOT NULL,
    stream_id uuid NULL,
    term text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_performance_releases PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.profiles (
    activation_status text NULL,
    avatar_url text NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    full_name text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    is_activated boolean NULL DEFAULT false,
    phone_number text NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_profiles PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.programs (
    color text NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    description text NULL,
    display_order decimal(18, 2) NULL,
    icon text NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    is_active boolean NULL DEFAULT false,
    title text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_programs PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.promotion_history (
    academic_year text NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    from_grade_id uuid NULL,
    from_stream_id uuid NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    learner_id uuid NOT NULL,
    notes text NULL,
    promotion_date text NOT NULL,
    to_grade_id uuid NOT NULL,
    to_stream_id uuid NULL,
    CONSTRAINT PK_promotion_history PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.school_events (
    category text NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    created_by text NULL,
    description text NULL,
    end_date text NULL,
    event_date text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    location text NULL,
    reminder_audiences text NOT NULL,
    reminder_days_before decimal(18, 2) NOT NULL,
    reminder_enabled boolean NOT NULL,
    reminder_grade_id uuid NULL,
    reminder_stream_id uuid NULL,
    title text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_school_events PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.school_info (
    address text NULL,
    bank_account_name text NULL,
    bank_account_number text NULL,
    bank_branch text NULL,
    bank_name text NULL,
    core_values text NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    developer_email text NULL,
    developer_phone text NULL,
    director_email text NULL,
    director_message text NULL,
    director_name text NULL,
    director_phone text NULL,
    director_photo_url text NULL,
    director_qualification text NULL,
    email text NULL,
    head_teacher_id uuid NULL,
    hero_background_url text NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    logo_url text NULL,
    mission text NULL,
    motto text NULL,
    mpesa_account_name text NULL,
    mpesa_paybill text NULL,
    payment_instructions text NULL,
    phone text NULL,
    school_name text NOT NULL,
    two_factor_enabled boolean NULL,
    two_factor_method text NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    vision text NULL,
    CONSTRAINT PK_school_info PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.staff_signatures (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    is_active boolean NOT NULL DEFAULT false,
    signature_url text NOT NULL,
    signer_id uuid NULL,
    signer_type text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_staff_signatures PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.streams (
    capacity decimal(18, 2) NULL,
    class_teacher_id uuid NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    grade_id uuid NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    name text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_streams PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.student_invoices (
    academic_year text NOT NULL,
    amount_paid decimal(18, 2) NOT NULL,
    balance_due decimal(18, 2) NOT NULL,
    cancellation_reason text NULL,
    cancelled_at text NULL,
    cancelled_by text NULL,
    created_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    discount_amount decimal(18, 2) NULL,
    discount_reason text NULL,
    due_date text NOT NULL,
    fee_structure_id uuid NOT NULL,
    generated_by text NULL,
    grade_id uuid NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    invoice_number text NOT NULL,
    issue_date text NOT NULL,
    learner_id uuid NOT NULL,
    notes text NULL,
    status text NOT NULL,
    stream_id uuid NULL,
    term text NOT NULL,
    total_amount decimal(18, 2) NOT NULL,
    updated_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_student_invoices PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.system_settings (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    description text NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    setting_key text NOT NULL,
    setting_value text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_system_settings PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.system_update_views (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    update_id uuid NOT NULL,
    user_id uuid NOT NULL,
    viewed_at text NOT NULL,
    CONSTRAINT PK_system_update_views PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.system_updates (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    created_by text NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    message text NOT NULL,
    title text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_system_updates PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.teacher_sessions (
    created_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    expires_at text NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    last_accessed text NULL,
    session_token text NOT NULL,
    teacher_id uuid NOT NULL,
    CONSTRAINT PK_teacher_sessions PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.teachers (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    department_id uuid NULL,
    email text NOT NULL,
    employee_number text NULL,
    first_name text NOT NULL,
    hired_date text NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    id_number text NULL,
    last_name text NOT NULL,
    phone text NULL,
    photo_url text NULL,
    salary decimal(18, 2) NULL,
    specialization text NULL,
    status text NULL,
    tsc_number text NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    user_id uuid NULL,
    CONSTRAINT PK_teachers PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.timetable_entries (
    academic_year text NOT NULL,
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    day_of_week decimal(18, 2) NOT NULL,
    end_time text NOT NULL,
    entry_type text NOT NULL,
    grade_id uuid NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    learning_area_id uuid NULL,
    room text NULL,
    start_time text NOT NULL,
    stream_id uuid NOT NULL,
    subject_name text NULL,
    teacher_id uuid NOT NULL,
    term text NOT NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_timetable_entries PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.transfer_records (
    created_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    destination_school text NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    learner_id uuid NOT NULL,
    reason text NULL,
    transfer_date text NOT NULL,
    CONSTRAINT PK_transfer_records PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.transport_routes (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    description text NULL,
    fee_amount decimal(18, 2) NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    is_active boolean NULL DEFAULT false,
    name text NOT NULL,
    pickup_points text NULL,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    CONSTRAINT PK_transport_routes PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.user_roles (
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP::text,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    role text NOT NULL,
    user_id uuid NOT NULL,
    CONSTRAINT PK_user_roles PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS public.public_school_info (
    address text NULL,
    core_values text NULL,
    created_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    director_email text NULL,
    director_message text NULL,
    director_name text NULL,
    director_phone text NULL,
    director_photo_url text NULL,
    director_qualification text NULL,
    email text NULL,
    hero_background_url text NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    logo_url text NULL,
    mission text NULL,
    motto text NULL,
    phone text NULL,
    school_name text NULL,
    updated_at text NULL DEFAULT CURRENT_TIMESTAMP::text,
    vision text NULL,
    CONSTRAINT PK_public_school_info PRIMARY KEY (id)
  );
