"use client";

import { useActionState } from "react";
import { addEmployee, updateEmployee } from "@/actions/employees";
import { SelectField, TextField } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialActionState } from "@/lib/action-state";
import { MEMBER_ROLES, MEMBER_ROLE_LABELS } from "@/lib/validation/organization";

const roleOptions = MEMBER_ROLES.map((r) => ({ value: r, label: MEMBER_ROLE_LABELS[r] }));

export interface EmployeeDefaults {
  id?: string;
  fullName?: string;
  email?: string;
  role?: string;
  departmentId?: string | null;
  employeeCode?: string | null;
  jobTitle?: string | null;
}

export function EmployeeForm({ defaults = {}, departments }: { defaults?: EmployeeDefaults; departments: { value: string; label: string }[] }) {
  const isEdit = Boolean(defaults.id);
  const [state, action] = useActionState(isEdit ? updateEmployee : addEmployee, initialActionState);

  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      {defaults.id && <input type="hidden" name="id" value={defaults.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="fullName" label="Full name" autoComplete="off" state={state} defaultValue={defaults.fullName} />
        {isEdit ? (
          <TextField name="emailDisplay" label="Email" state={state} defaultValue={defaults.email} disabled hint="The email is the sign-in identity and cannot be changed here." />
        ) : (
          <TextField name="email" label="Work email" type="email" autoComplete="off" state={state} hint="An invitation to set a password is sent to this address." />
        )}
        <SelectField name="role" label="Role" options={roleOptions} state={state} defaultValue={defaults.role ?? "employee"} />
        <SelectField
          name="departmentId"
          label="Department"
          options={departments}
          state={state}
          defaultValue={defaults.departmentId}
          placeholder="No department"
          allowEmpty
        />
        <TextField name="employeeCode" label="Employee ID (optional)" state={state} defaultValue={defaults.employeeCode} />
        <TextField name="jobTitle" label="Job title (optional)" state={state} defaultValue={defaults.jobTitle} />
      </div>
      <SubmitButton pendingText={isEdit ? "Saving…" : "Sending invitation…"}>{isEdit ? "Save changes" : "Add employee"}</SubmitButton>
    </form>
  );
}
