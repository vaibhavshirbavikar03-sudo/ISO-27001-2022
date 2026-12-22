import { expect, test } from "@playwright/test";
import { API, KEY, rest, tokenFor } from "./api-client";
import { SEED } from "./helpers";

/**
 * Direct calls to the Supabase REST API with a signed-in user's token — what an
 * attacker could do from the browser console. RLS must confine every result.
 */
test.skip(!KEY, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY not set");

test("anonymous API callers read nothing", async () => {
  for (const table of ["organizations", "organization_members", "users", "departments", "audit_logs"]) {
    const res = await rest(null, `${table}?select=*`);
    expect([401, 403]).toContain(res.status);
  }
});

test("an employee's token cannot read other tenants or colleagues", async () => {
  const token = await tokenFor(SEED.northwindEmployee);
  const orgs = (await (await rest(token, "organizations?select=name")).json()) as { name: string }[];
  expect(orgs.map((o) => o.name)).toEqual(["Northwind Health (Sample)"]);
  const members = (await (await rest(token, "organization_members?select=id")).json()) as unknown[];
  expect(members).toHaveLength(1);
  const users = (await (await rest(token, "users?select=email")).json()) as { email: string }[];
  expect(users.map((u) => u.email)).toEqual([SEED.northwindEmployee]);
});

test("an employee's token cannot escalate privileges or call server-only functions", async () => {
  const token = await tokenFor(SEED.northwindEmployee);
  const escalate = await rest(token, "users?email=eq.employee@northwind.example.test", { method: "PATCH", body: JSON.stringify({ is_super_admin: true }) });
  expect(escalate.ok).toBe(false);
  const role = await rest(token, "organization_members?id=eq.a0000000-0000-4000-a000-0000000000a3&select=id", { method: "PATCH", body: JSON.stringify({ role: "org_admin" }) });
  expect(await role.json()).toEqual([]);
  for (const fn of ["register_organization", "record_audit", "rate_limit_hit"]) {
    const res = await rest(token, `rpc/${fn}`, { method: "POST", body: "{}" });
    expect(res.ok).toBe(false);
  }
  const status = await rest(token, "rpc/set_organization_status", {
    method: "POST",
    body: JSON.stringify({ p_org: "b0000000-0000-4000-a000-000000000000", p_status: "suspended" }),
  });
  expect(status.ok).toBe(false);
});

test("an org admin's token cannot touch another organization", async () => {
  const token = await tokenFor(SEED.northwindAdmin);
  const members = (await (await rest(token, "organization_members?organization_id=eq.b0000000-0000-4000-a000-000000000000&select=id")).json()) as unknown[];
  expect(members).toEqual([]);
  const insert = await rest(token, "departments", {
    method: "POST",
    body: JSON.stringify({ organization_id: "b0000000-0000-4000-a000-000000000000", name: "Injected" }),
  });
  expect(insert.ok).toBe(false);
  const audit = await rest(token, "audit_logs", { method: "POST", body: JSON.stringify({ action: "auth.login", entity_type: "user" }) });
  expect(audit.ok).toBe(false);
});

test("framework library: only platform admins write, others see published content only", async () => {
  const token = await tokenFor(SEED.northwindAdmin);
  const fw = await rest(token, "frameworks", {
    method: "POST",
    body: JSON.stringify({ code: "INJECTED", name: "Injected", short_name: "Inj", category_id: "f0000000-0000-4000-8000-000000000001" }),
  });
  expect(fw.ok).toBe(false);
  const edit = await rest(token, "frameworks?code=eq.GDPR&select=id", { method: "PATCH", body: JSON.stringify({ name: "Hijacked" }) });
  expect(await edit.json()).toEqual([]);
  const drafts = (await (await rest(token, "training_modules?status=neq.published&select=id")).json()) as unknown[];
  expect(drafts).toEqual([]);
  // Another organization's private module is invisible.
  const contoso = (await (await rest(token, "training_modules?organization_id=eq.b0000000-0000-4000-a000-000000000000&select=id")).json()) as unknown[];
  expect(contoso).toEqual([]);
  // Cannot select a framework on behalf of another organization.
  const sel = await rest(token, "organization_frameworks", {
    method: "POST",
    body: JSON.stringify({
      organization_id: "b0000000-0000-4000-a000-000000000000",
      framework_id: "f1000000-0000-4000-8000-000000000004",
      framework_version_id: "00000000-0000-4000-8000-000000000000",
    }),
  });
  expect(sel.ok).toBe(false);
  // Employees cannot select frameworks for their own organization either.
  const emp = await tokenFor(SEED.northwindEmployee);
  const empSel = await rest(emp, "organization_frameworks?framework_id=eq.f1000000-0000-4000-8000-000000000001", { method: "DELETE" });
  expect(await empSel.json()).toEqual([]);
});

test("training content: no direct storage access, no status changes without review, no cross-tenant reads", async () => {
  const token = await tokenFor(SEED.northwindAdmin);
  // Users have no storage policies: uploads and reads need a server-issued signed URL.
  const upload = await fetch(`${API}/storage/v1/object/training-content/a0000000-0000-4000-a000-000000000000/x.pdf`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/pdf" },
    body: "%PDF-1.4",
  });
  expect(upload.ok).toBe(false);
  const list = await fetch(`${API}/storage/v1/object/list/training-content`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prefix: "" }),
  });
  expect(list.ok ? ((await list.json()) as unknown[]).length : 0).toBe(0);

  // Status changes go only through review_module (column privilege revoked).
  const status = await rest(token, "training_modules?id=eq.d1000000-0000-4000-a000-000000000003", { method: "PATCH", body: JSON.stringify({ status: "published" }) });
  expect(status.ok).toBe(false);
  // Cannot review another organization's module.
  const review = await rest(token, "rpc/review_module", { method: "POST", body: JSON.stringify({ p_module: "d2000000-0000-4000-a000-000000000001", p_action: "archived" }) });
  expect(review.ok).toBe(false);
  // Another organization's lessons are invisible; review history is not writable.
  const lessons = (await (await rest(token, "training_lessons?select=id&module_id=eq.d2000000-0000-4000-a000-000000000001")).json()) as unknown[];
  expect(lessons).toEqual([]);
  const forged = await rest(token, "content_reviews", {
    method: "POST",
    body: JSON.stringify({ module_id: "d1000000-0000-4000-a000-000000000003", action: "approved", from_status: "in_review", to_status: "published" }),
  });
  expect(forged.ok).toBe(false);
  // Assets cannot be pointed at another organization's storage folder.
  const asset = await rest(token, "training_assets", {
    method: "POST",
    body: JSON.stringify({
      lesson_id: "d3000000-0000-4000-a000-000000000004",
      kind: "pdf",
      file_name: "x.pdf",
      storage_path: "b0000000-0000-4000-a000-000000000000/d2000000-0000-4000-a000-000000000001/d3000000-0000-4000-a000-000000000004/00000000-0000-4000-a000-000000000000.pdf",
      mime_type: "application/pdf",
      size_bytes: 1,
    }),
  });
  expect(asset.ok).toBe(false);
});

test("training assignments: statuses and notifications cannot be forged, other tenants are invisible", async () => {
  const SAMPLE = "d5000000-0000-4000-a000-000000000001";
  const emp = await tokenFor(SEED.northwindEmployee);
  // Employees read their own status rows only, and cannot change them.
  const own = (await (await rest(emp, "user_assignments?select=user_id")).json()) as { user_id: string }[];
  expect(own.length).toBeGreaterThan(0);
  expect(new Set(own.map((r) => r.user_id))).toEqual(new Set(["0000000a-0000-4000-a000-000000000003"]));
  const forge = await rest(emp, `user_assignments?assignment_id=eq.${SAMPLE}`, { method: "PATCH", body: JSON.stringify({ status: "completed" }) });
  expect(forge.ok).toBe(false);
  const notify = await rest(emp, "notifications", {
    method: "POST",
    body: JSON.stringify({ user_id: "0000000a-0000-4000-a000-000000000004", type: "assignment_reminder", title: "Phish", link: "/learn" }),
  });
  expect(notify.ok).toBe(false);
  const remind = await rest(emp, "rpc/send_assignment_reminders", { method: "POST", body: JSON.stringify({ p_assignment: SAMPLE }) });
  expect(remind.ok).toBe(false);
  // Assignment targeting is admin-only.
  expect(await (await rest(emp, "assignment_targets?select=id")).json()).toEqual([]);

  // Another organization's admin sees nothing and cannot act.
  const contoso = await tokenFor(SEED.contosoAdmin);
  expect(await (await rest(contoso, `training_assignments?select=id&id=eq.${SAMPLE}`)).json()).toEqual([]);
  expect(await (await rest(contoso, `assignment_progress?select=id&assignment_id=eq.${SAMPLE}`)).json()).toEqual([]);
  expect(await (await rest(contoso, "notifications?select=id&user_id=eq.0000000a-0000-4000-a000-000000000003")).json()).toEqual([]);
  for (const [fn, body] of [
    ["cancel_training_assignment", { p_assignment: SAMPLE }],
    ["send_assignment_reminders", { p_assignment: SAMPLE }],
    ["add_assignment_targets", { p_assignment: SAMPLE, p_department_ids: [], p_member_ids: [SEED.contosoEmployeeMemberId] }],
  ] as const) {
    const res = await rest(contoso, `rpc/${fn}`, { method: "POST", body: JSON.stringify(body) });
    expect(res.ok, fn).toBe(false);
  }
  const create = await rest(contoso, "rpc/create_training_assignment", {
    method: "POST",
    body: JSON.stringify({
      p_org: "a0000000-0000-4000-a000-000000000000",
      p_title: "Cross-tenant",
      p_description: "",
      p_framework: null,
      p_module_ids: ["d1000000-0000-4000-a000-000000000001"],
      p_target: "organization",
      p_department_ids: [],
      p_member_ids: [],
      p_assigned_on: new Date().toISOString().slice(0, 10),
      p_due_on: new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10),
      p_pass_percentage: 70,
      p_max_attempts: 3,
      p_certificate_enabled: true,
    }),
  });
  expect(create.ok).toBe(false);
});

test("learning progress: completion and time cannot be forged", async () => {
  const emp = await tokenFor(SEED.northwindEmployee);
  const lesson = "d3000000-0000-4000-a000-000000000001";
  const forged = await rest(emp, "lesson_progress", {
    method: "POST",
    body: JSON.stringify({ organization_id: "a0000000-0000-4000-a000-000000000000", member_id: "a0000000-0000-4000-a000-0000000000a3", user_id: "0000000a-0000-4000-a000-000000000003", module_id: "d1000000-0000-4000-a000-000000000001", lesson_id: lesson, completed_at: new Date().toISOString(), seconds_spent: 9999 }),
  });
  expect(forged.ok).toBe(false);
  const start = await rest(emp, "rpc/start_lesson", { method: "POST", body: JSON.stringify({ p_lesson: lesson }) });
  expect(start.ok).toBe(true);
  // Completing straight away is refused: the server has measured almost no reading time.
  const complete = await rest(emp, "rpc/complete_lesson", { method: "POST", body: JSON.stringify({ p_lesson: lesson }) });
  expect(complete.ok).toBe(false);
  expect(((await complete.json()) as { message: string }).message).toMatch(/Spend at least/);
  // Another organization's lesson cannot be opened.
  const other = await rest(emp, "rpc/start_lesson", { method: "POST", body: JSON.stringify({ p_lesson: "d3000000-0000-4000-a000-000000000004" }) });
  expect(other.ok).toBe(false);
});

test("assessments: answer keys and question banks stay server-side, scores cannot be forged", async () => {
  const emp = await tokenFor(SEED.northwindEmployee);
  // Learners cannot read the bank or the options' correctness flags.
  for (const table of ["assessment_questions", "assessment_options", "attempt_questions", "module_quiz_settings"]) {
    const res = await rest(emp, `${table}?select=*`);
    const body = await res.json();
    expect(res.ok ? body : []).toEqual([]);
  }
  // No direct writes to attempts.
  const forged = await rest(emp, "assessment_attempts", {
    method: "POST",
    body: JSON.stringify({ user_assignment_id: "00000000-0000-4000-a000-000000000000", passed: true, score_percent: 100 }),
  });
  expect(forged.ok).toBe(false);
  // Question authoring is for content managers only.
  const save = await rest(emp, "rpc/save_question", {
    method: "POST",
    body: JSON.stringify({ p_question: null, p_module: "d1000000-0000-4000-a000-000000000001", p_type: "true_false", p_scenario: null, p_prompt: "Forged question?", p_explanation: null, p_options: [{ text: "True", correct: true }, { text: "False", correct: false }], p_ai_assisted: false }),
  });
  expect(save.ok).toBe(false);
  // The learner's own summary carries no question content.
  const mine = await rest(emp, "rpc/my_assessments", { method: "POST", body: "{}" });
  expect(mine.ok).toBe(true);
  expect(JSON.stringify(await mine.json())).not.toMatch(/correct|prompt/);
});
