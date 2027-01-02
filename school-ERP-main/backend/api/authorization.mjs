export const PUBLIC_RPC_PROCEDURES = new Set([
  "generate_application_number",
  "login_learner_with_session",
  "get_learner_portal_status",
  "login_teacher_with_session",
  "login_parent_with_session",
  "validate_learner_credentials",
  "validate_teacher_credentials",
]);

export const PORTAL_RPC_PROCEDURES = new Set([
  "change_learner_password_by_session",
  "delete_learner_session",
  "delete_parent_session",
  "delete_teacher_session",
  "get_active_learners_for_teacher_session",
  "get_attendance_sheet_for_teacher_session",
  "get_class_learners_for_teacher_session",
  "get_class_performance_for_teacher_session",
  "get_learning_materials_for_learner_session",
  "get_learning_materials_for_teacher_session",
  "get_learner_fee_summary_by_session",
  "get_learner_performance_by_session",
  "get_learner_performance_positions_by_session",
  "get_learner_statement_by_session",
  "get_learner_class_teacher",
  "get_learner_timetable_by_session",
  "get_messages_for_learner_session",
  "get_parent_teacher_messages_for_learner",
  "get_school_messages_for_learner_session",
  "get_teacher_learner_messages",
  "get_teacher_dashboard_data",
  "get_teacher_message_conversations",
  "get_teacher_timetable_by_session",
  "create_learning_material_for_teacher_session",
  "save_attendance_for_teacher_session",
  "save_marks_for_teacher_session",
  "send_parent_teacher_message",
  "send_teacher_parent_message",
  "validate_learner_session",
  "validate_parent_session",
  "validate_teacher_session",
]);

const PORTAL_RPC_ROLES = new Map([
  ["change_learner_password_by_session", "learner"],
  ["delete_learner_session", "learner"],
  ["delete_parent_session", "parent"],
  ["delete_teacher_session", "teacher"],
  ["get_active_learners_for_teacher_session", "teacher"],
  ["get_attendance_sheet_for_teacher_session", "teacher"],
  ["get_class_learners_for_teacher_session", "teacher"],
  ["get_class_performance_for_teacher_session", "teacher"],
  ["get_learning_materials_for_learner_session", "learner"],
  ["get_learning_materials_for_teacher_session", "teacher"],
  ["get_learner_class_teacher", "learner"],
  ["get_learner_fee_summary_by_session", "learner"],
  ["get_learner_performance_by_session", "learner"],
  ["get_learner_performance_positions_by_session", "learner"],
  ["get_learner_statement_by_session", "learner"],
  ["get_learner_timetable_by_session", "learner"],
  ["get_messages_for_learner_session", "learner"],
  ["get_parent_teacher_messages_for_learner", "learner"],
  ["get_school_messages_for_learner_session", "learner"],
  ["get_teacher_dashboard_data", "teacher"],
  ["get_teacher_learner_messages", "teacher"],
  ["get_teacher_message_conversations", "teacher"],
  ["get_teacher_timetable_by_session", "teacher"],
  ["create_learning_material_for_teacher_session", "teacher"],
  ["save_attendance_for_teacher_session", "teacher"],
  ["save_marks_for_teacher_session", "teacher"],
  ["send_parent_teacher_message", "learner"],
  ["send_teacher_parent_message", "teacher"],
  ["validate_learner_session", "learner"],
  ["validate_parent_session", "parent"],
  ["validate_teacher_session", "teacher"],
]);

const PUBLIC_TABLE_OPERATIONS = new Map([
  ["application_settings", new Set(["select"])],
  ["applications", new Set(["insert"])],
  ["blog_likes", new Set(["insert"])],
  ["blogs", new Set(["select"])],
  ["contact_messages", new Set(["insert"])],
  ["gallery_images", new Set(["select"])],
  ["page_visits", new Set(["insert"])],
  ["programs", new Set(["select"])],
  ["public_school_info", new Set(["select"])],
]);

const FINANCE_READ_TABLES = new Set([
  "academic_periods",
  "academic_years",
  "fee_payments",
  "fee_structures",
  "fee_structure_items",
  "fee_transactions",
  "grades",
  "learner_discounts",
  "learners",
  "other_payments",
  "profiles",
  "school_info",
  "student_invoices",
  "user_roles",
]);

const FINANCE_WRITE_TABLES = new Set([
  "fee_payments",
  "fee_structures",
  "fee_structure_items",
  "fee_transactions",
  "learner_discounts",
  "other_payments",
  "student_invoices",
]);

const FINANCE_RPC_PROCEDURES = new Set([
  "bulk_generate_term_invoices",
  "generate_learner_invoice",
  "generate_transaction_number",
]);

const LEARNER_READ_TABLES = new Set([
  "grades",
  "learning_areas",
  "performance_records",
  "public_school_info",
  "school_info",
  "streams",
]);

const TEACHER_READ_TABLES = new Set([
  "academic_periods",
  "academic_years",
  "exam_types",
  "grade_learning_areas",
  "grades",
  "learning_areas",
  "public_school_info",
  "streams",
]);

export function tableAccess(principal, table, operation, searchParams) {
  const tableName = table.split(".").pop();
  if (!principal) return PUBLIC_TABLE_OPERATIONS.get(tableName)?.has(operation) ?? false;

  if (principal.role === "admin" || principal.role === "developer") return true;
  if (principal.role === "finance") {
    if (operation !== "select") return FINANCE_WRITE_TABLES.has(tableName);
    return FINANCE_READ_TABLES.has(tableName) ||
      tableName === "teachers" &&
        searchParams?.get("select") === "id" &&
        searchParams.get("count") === "exact" &&
        searchParams.get("head") === "true";
  }
  if (principal.role === "learner") {
    return operation === "select" && LEARNER_READ_TABLES.has(tableName) ||
      tableName === "activity_logs" && operation === "insert";
  }
  if (principal.role === "teacher") {
    return operation === "select" && TEACHER_READ_TABLES.has(tableName) ||
      principal.kind === "staff" && operation === "select" && ["profiles", "user_roles"].includes(tableName) ||
      tableName === "activity_logs" && operation === "insert";
  }
  return false;
}

export function rpcAccess(principal, procedure) {
  if (PUBLIC_RPC_PROCEDURES.has(procedure)) return "public";
  if (PORTAL_RPC_PROCEDURES.has(procedure)) return "portal";
  if (!principal) return false;
  if (principal.role === "admin" || principal.role === "developer") return true;
  return principal.role === "finance" && FINANCE_RPC_PROCEDURES.has(procedure);
}

export function portalRpcRole(procedure) {
  return PORTAL_RPC_ROLES.get(procedure) || null;
}
