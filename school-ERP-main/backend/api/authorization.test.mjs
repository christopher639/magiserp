import test from "node:test";
import assert from "node:assert/strict";
import {
  PORTAL_RPC_PROCEDURES,
  PUBLIC_RPC_PROCEDURES,
  portalRpcRole,
  rpcAccess,
  tableAccess,
} from "./authorization.mjs";

test("public table access is restricted to public operations", () => {
  assert.equal(tableAccess(null, "blogs", "select"), true);
  assert.equal(tableAccess(null, "blogs", "delete"), false);
  assert.equal(tableAccess(null, "learners", "select"), false);
  assert.equal(tableAccess(null, "applications", "insert"), true);
  assert.equal(tableAccess(null, "applications", "select"), false);
});

test("staff table and RPC access follows role permissions", () => {
  assert.equal(tableAccess({ role: "admin" }, "learners", "delete"), true);
  assert.equal(tableAccess({ role: "finance" }, "student_invoices", "update"), true);
  assert.equal(tableAccess({ role: "finance" }, "user_roles", "select"), true);
  assert.equal(tableAccess({ role: "finance" }, "user_roles", "update"), false);
  assert.equal(
    tableAccess(
      { role: "finance" },
      "teachers",
      "select",
      new URLSearchParams("select=id&count=exact&head=true"),
    ),
    true,
  );
  assert.equal(
    tableAccess({ role: "finance" }, "teachers", "select", new URLSearchParams("select=*")),
    false,
  );
  assert.equal(tableAccess({ role: "teacher", kind: "staff" }, "user_roles", "select"), true);
  assert.equal(tableAccess({ role: "teacher", kind: "staff" }, "profiles", "update"), false);
  assert.equal(tableAccess({ role: "teacher", kind: "portal" }, "user_roles", "select"), false);
  assert.equal(tableAccess({ role: "teacher", kind: "portal" }, "public_school_info", "select"), true);
  assert.equal(rpcAccess({ role: "finance" }, "generate_learner_invoice"), true);
  assert.equal(rpcAccess({ role: "finance" }, "delete_user"), false);
  assert.equal(rpcAccess({ role: "teacher" }, "delete_user"), false);
});

test("portal RPC access is explicitly allowlisted", () => {
  assert.equal(PORTAL_RPC_PROCEDURES.has("get_class_performance_for_teacher_session"), true);
  assert.equal(rpcAccess(null, "get_class_performance_for_teacher_session"), "portal");
  assert.equal(PORTAL_RPC_PROCEDURES.has("save_marks_for_teacher_session"), true);
  assert.equal(PORTAL_RPC_PROCEDURES.has("get_teacher_dashboard_data"), true);
  assert.equal(PORTAL_RPC_PROCEDURES.has("get_school_messages_for_learner_session"), true);
  assert.equal(portalRpcRole("send_parent_teacher_message"), "learner");
  assert.equal(portalRpcRole("send_teacher_parent_message"), "teacher");
  assert.equal(portalRpcRole("validate_parent_session"), "parent");
  assert.equal(rpcAccess(null, "delete_user"), false);
});

test("portal login and learner status checks remain publicly callable", () => {
  assert.equal(PUBLIC_RPC_PROCEDURES.has("login_parent_with_session"), true);
  assert.equal(PUBLIC_RPC_PROCEDURES.has("get_learner_portal_status"), true);
  assert.equal(rpcAccess(null, "login_parent_with_session"), "public");
});
