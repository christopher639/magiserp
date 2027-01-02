import { databasePool } from "./database.mjs";
import { escapeHtml, sendResendEmail } from "./email.mjs";

const policies = new Map([
  ["send-contact-confirmation", { access: "public" }],
  ["send-application-confirmation", { access: "public" }],
  ["send-application-status", { roles: ["admin", "developer"] }],
  ["send-report-card-email", { roles: ["admin", "developer", "finance"] }],
  ["send-admin-notification-sms", { access: "public" }],
  ["send-otp-sms", { access: "public" }],
  ["reset-password", { access: "public" }],
  ["ai-tutor", { portalRole: "learner" }],
  ["school-assistant", { roles: ["admin", "developer", "finance"] }],
  ["manage-teacher-signature", { portalRole: "teacher" }],
  ["mpesa-stk-push", { roles: ["admin", "developer", "finance"], portalRole: "learner" }],
  ["mpesa-simulate", { roles: ["admin", "developer"] }],
  ["send-bulk-sms", { roles: ["admin", "developer"] }],
  ["send-performance-sms", { roles: ["admin", "developer"] }],
  ["send-reply-message", { roles: ["admin", "developer"] }],
  ["automated-fee-reminder", { roles: ["admin", "developer", "finance"] }],
  ["sms-balance", { roles: ["admin", "developer", "finance"] }],
  ["send-credentials-sms", { roles: ["admin", "developer"] }],
  ["report-bug-issue", { roles: ["admin", "developer", "finance", "teacher", "learner"] }],
  ["admin-change-learner-password", { roles: ["admin", "developer"] }],
  ["send-event-reminders", { roles: ["admin", "developer"] }],
]);

const unavailableServices = new Map([
  ["send-admin-notification-sms", "SMS"],
  ["send-otp-sms", "SMS"],
  ["send-bulk-sms", "SMS"],
  ["send-performance-sms", "SMS"],
  ["send-credentials-sms", "SMS"],
  ["sms-balance", "SMS"],
  ["automated-fee-reminder", "SMS"],
  ["send-event-reminders", "SMS"],
  ["ai-tutor", "AI"],
  ["school-assistant", "AI"],
  ["mpesa-stk-push", "M-Pesa"],
  ["mpesa-simulate", "M-Pesa"],
  ["manage-teacher-signature", "file storage"],
  ["send-reply-message", "messaging"],
  ["report-bug-issue", "issue tracking"],
  ["reset-password", "password recovery"],
  ["admin-change-learner-password", "password management"],
]);

export function functionPolicy(name) {
  return policies.get(name) || null;
}

export async function executeFunction(name, payload, dependencies = {}) {
  if (!policies.has(name)) {
    const error = new Error(`Unknown function: ${name}`);
    error.statusCode = 404;
    throw error;
  }
  const service = unavailableServices.get(name);
  const implemented = new Set([
    "send-contact-confirmation",
    "send-application-confirmation",
    "send-application-status",
    "send-report-card-email",
  ]);
  if (!implemented.has(name)) {
    const error = new Error(service
      ? `${service} integration is not configured. This function was not run.`
      : `The ${name} function is not implemented.`);
    error.statusCode = 501;
    throw error;
  }

  const body = normalizePayload(payload);
  const pool = dependencies.pool || databasePool();
  const sendEmail = dependencies.sendEmail || sendResendEmail;
  if (name === "send-contact-confirmation") return sendContactConfirmation(body, pool, sendEmail);
  if (name === "send-application-confirmation") return sendApplicationConfirmation(body, pool, sendEmail);
  if (name === "send-application-status") return sendApplicationStatus(body, pool, sendEmail);
  return sendReportCardEmail(body, pool, sendEmail);
}

async function sendContactConfirmation(body, pool, sendEmail) {
  const name = requiredString(body.name, "name", 160);
  const email = requiredString(body.email, "email", 320);
  const message = requiredString(body.message, "message", 4000);
  const existing = await pool.query(
    `SELECT id FROM public.contact_messages
     WHERE lower(email) = lower($1) AND name = $2 AND message = $3
     ORDER BY created_at DESC LIMIT 1`,
    [email, name, message],
  );
  if (!existing.rows.length) throw httpError(403, "The submitted contact message could not be verified.");
  await sendEmail({
    to: email,
    subject: "We received your message",
    html: `<p>Hello ${escapeHtml(name)},</p><p>Thank you for contacting the school. Your message has been received.</p>`,
  });
  return { success: true, message: "Confirmation email sent." };
}

async function sendApplicationConfirmation(body, pool, sendEmail) {
  const applicationNumber = requiredString(body.applicationNumber, "application number", 120);
  const email = requiredString(body.parentEmail, "parent email", 320);
  const result = await pool.query(
    `SELECT application_number, parent_first_name, first_name, last_name, applying_for_grade_name
     FROM public.applications
     WHERE application_number = $1 AND lower(parent_email) = lower($2)
     LIMIT 1`,
    [applicationNumber, email],
  );
  const application = result.rows[0];
  if (!application) throw httpError(403, "The application details could not be verified.");
  await sendEmail({
    to: email,
    subject: `Application received - ${application.application_number}`,
    html: `<p>Hello ${escapeHtml(application.parent_first_name)},</p>
      <p>We received the application for ${escapeHtml(`${application.first_name} ${application.last_name}`)}.</p>
      <p>Application number: <strong>${escapeHtml(application.application_number)}</strong></p>
      <p>Grade: ${escapeHtml(application.applying_for_grade_name)}</p>`,
  });
  return { success: true, message: "Application confirmation email sent." };
}

async function sendApplicationStatus(body, pool, sendEmail) {
  const applicationNumber = requiredString(body.applicationNumber, "application number", 120);
  const email = requiredString(body.parentEmail, "parent email", 320);
  const status = String(body.status || "").toLowerCase();
  if (!["approve", "approved", "reject", "rejected"].includes(status)) {
    throw httpError(400, "Application status must be approve or reject.");
  }
  const result = await pool.query(
    `SELECT application_number, parent_first_name, first_name, last_name
     FROM public.applications
     WHERE application_number = $1 AND lower(parent_email) = lower($2)
     LIMIT 1`,
    [applicationNumber, email],
  );
  const application = result.rows[0];
  if (!application) throw httpError(404, "The application could not be found.");
  const approved = status === "approve" || status === "approved";
  const reason = approved ? "" : body.rejectionReason ? `<p>Reason: ${escapeHtml(body.rejectionReason)}</p>` : "";
  await sendEmail({
    to: email,
    subject: `Application ${approved ? "approved" : "update"} - ${application.application_number}`,
    html: `<p>Hello ${escapeHtml(application.parent_first_name)},</p>
      <p>The application for ${escapeHtml(`${application.first_name} ${application.last_name}`)} has been ${approved ? "approved" : "reviewed"}.</p>
      ${reason}`,
  });
  return { success: true, message: "Application status email sent." };
}

async function sendReportCardEmail(body, pool, sendEmail) {
  const learnerId = requiredString(body.learnerId, "learner id", 36);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(learnerId)) {
    throw httpError(400, "A valid learner id is required.");
  }
  const recipientEmail = requiredString(body.recipientEmail, "recipient email", 320);
  const academicYear = requiredString(body.academicYear, "academic year", 40);
  const term = body.term ? requiredString(body.term, "term", 40) : null;
  const examType = body.examType ? requiredString(body.examType, "exam type", 80) : null;
  const learnerResult = await pool.query(
    `SELECT l.first_name, l.last_name, l.admission_number, g.name AS grade_name
     FROM public.learners l
     LEFT JOIN public.grades g ON g.id = l.current_grade_id
     WHERE l.id = $1::uuid
     LIMIT 1`,
    [learnerId],
  );
  const learner = learnerResult.rows[0];
  if (!learner) throw httpError(404, "Learner not found.");
  const records = await pool.query(
    `SELECT la.name AS learning_area, pr.marks, pr.grade_letter, pr.remarks
     FROM public.performance_records pr
     JOIN public.learning_areas la ON la.id = pr.learning_area_id
     WHERE pr.learner_id = $1::uuid
       AND pr.academic_year = $2
       AND ($3::text IS NULL OR pr.term = $3)
       AND ($4::text IS NULL OR lower(pr.exam_type) = lower($4))
     ORDER BY la.name`,
    [learnerId, academicYear, term, examType],
  );
  if (!records.rows.length) throw httpError(404, "No marks were found for the selected report period.");

  const resultsTable = records.rows.map((record) =>
    `<tr><td>${escapeHtml(record.learning_area)}</td><td>${escapeHtml(record.marks)}</td><td>${escapeHtml(record.grade_letter)}</td><td>${escapeHtml(record.remarks)}</td></tr>`,
  ).join("");
  const termLabel = term ? `, ${escapeHtml(term)}` : "";
  await sendEmail({
    to: recipientEmail,
    subject: `Academic report - ${learner.first_name} ${learner.last_name} - ${academicYear}`,
    html: `<h2>Academic report</h2>
      <p>Learner: ${escapeHtml(`${learner.first_name} ${learner.last_name}`)}</p>
      <p>Admission number: ${escapeHtml(learner.admission_number)}</p>
      <p>Grade: ${escapeHtml(learner.grade_name)}</p>
      <p>Period: ${escapeHtml(academicYear)}${termLabel}${examType ? `, ${escapeHtml(examType)}` : ""}</p>
      <table border="1" cellpadding="6" cellspacing="0"><thead><tr><th>Learning area</th><th>Marks</th><th>Grade</th><th>Remarks</th></tr></thead><tbody>${resultsTable}</tbody></table>`,
  });
  return { success: true, message: "Report card email sent." };
}

function normalizePayload(payload) {
  if (typeof payload === "string") {
    try { payload = JSON.parse(payload); } catch { throw httpError(400, "Function body must be valid JSON."); }
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw httpError(400, "Function body must be a JSON object.");
  }
  return payload;
}

function requiredString(value, label, maxLength) {
  if (typeof value !== "string" || !value.trim() || value.length > maxLength) {
    throw httpError(400, `A valid ${label} is required.`);
  }
  return value.trim();
}

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}
