"use client";

import { useActionState, useMemo, useState } from "react";
import { createAssignment } from "@/actions/assignments";
import { TextAreaField, TextField } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { Badge, Card, CardBody, CardHeader, FormField, Select } from "@/components/ui";
import { initialActionState } from "@/lib/action-state";
import { ASSIGNMENT_TARGETS, ASSIGNMENT_TARGET_LABELS, type AssignmentTarget } from "@/lib/validation/assignments";
import { MemberPicker, type PickerMember } from "./member-picker";

export interface ModuleOption {
  id: string;
  title: string;
  frameworkId: string | null;
  frameworkName: string | null;
  type: string;
  minutes: number | null;
}

export interface AssignmentFormProps {
  frameworks: { id: string; name: string }[];
  modules: ModuleOption[];
  departments: { id: string; name: string; members: number }[];
  members: PickerMember[];
  today: string;
  defaultDue: string;
  defaultPassPercentage?: number;
  defaultMaxAttempts?: number;
  initialFramework?: string;
}

function FieldError({ id, error }: { id: string; error?: string }) {
  return error ? (
    <p id={id} role="alert" className="text-sm text-red-600">
      {error}
    </p>
  ) : null;
}

export function AssignmentForm({ frameworks, modules, departments, members, today, defaultDue, initialFramework = "", defaultPassPercentage = 70, defaultMaxAttempts = 3 }: AssignmentFormProps) {
  const [state, action] = useActionState(createAssignment, initialActionState);
  const [frameworkId, setFrameworkId] = useState(initialFramework);
  const [moduleIds, setModuleIds] = useState<string[]>([]);
  const [target, setTarget] = useState<AssignmentTarget>("organization");
  const [departmentIds, setDepartmentIds] = useState<string[]>([]);
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [certificate, setCertificate] = useState(true);

  const visibleModules = useMemo(
    () => modules.filter((m) => !frameworkId || m.frameworkId === frameworkId || m.frameworkId === null),
    [modules, frameworkId],
  );
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const errors = state.fieldErrors ?? {};

  const estimatedAssignees =
    target === "organization"
      ? members.length
      : target === "departments"
        ? members.filter((m) => m.departmentId && departmentIds.includes(m.departmentId)).length
        : memberIds.length;

  return (
    <form action={action} noValidate className="space-y-6">
      <FormMessage state={state} />

      <Card>
        <CardHeader title="1. Training" description="Choose a framework and the published modules to assign." />
        <CardBody className="space-y-4">
          <TextField name="title" label="Assignment title" state={state} hint="For example: Annual information security awareness 2027" />
          <TextAreaField name="description" label="Instructions for employees (optional)" state={state} rows={2} />
          <FormField id="frameworkId" label="Framework" hint="Organization-specific modules are always listed.">
            <Select
              id="frameworkId"
              name="frameworkId"
              value={frameworkId}
              onChange={(e) => {
                const next = e.target.value;
                setFrameworkId(next);
                setModuleIds((ids) => ids.filter((id) => modules.some((m) => m.id === id && (!next || m.frameworkId === next || m.frameworkId === null))));
              }}
            >
              <option value="">Any framework</option>
              {frameworks.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </Select>
          </FormField>

          <fieldset aria-describedby={errors.moduleIds ? "moduleIds-error" : undefined}>
            <legend className="mb-2 text-sm font-medium text-slate-700">
              Modules <span className="font-normal text-muted">({moduleIds.length} selected)</span>
            </legend>
            {visibleModules.length === 0 ? (
              <p className="rounded-md border border-dashed border-border p-4 text-sm text-muted">
                No published modules are available{frameworkId ? " for this framework" : ""}. Publish custom content or select frameworks with published training first.
              </p>
            ) : (
              <ul className="divide-y divide-border rounded-md border border-border">
                {visibleModules.map((m) => (
                  <li key={m.id}>
                    <label className="flex cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-slate-50">
                      <input
                        type="checkbox"
                        name="moduleIds"
                        value={m.id}
                        checked={moduleIds.includes(m.id)}
                        onChange={() => setModuleIds((ids) => toggle(ids, m.id))}
                        className="mt-0.5 size-4 rounded border-slate-300"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-ink">{m.title}</span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                          {m.frameworkName ? <span>{m.frameworkName}</span> : <Badge tone="info">Organization-specific</Badge>}
                          {m.type === "policy" && <Badge>Policy</Badge>}
                          {m.minutes ? <span>{m.minutes} min</span> : null}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            <FieldError id="moduleIds-error" error={errors.moduleIds} />
          </fieldset>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="2. Assign to" description="Everyone, selected departments or selected employees." />
        <CardBody className="space-y-4">
          <fieldset>
            <legend className="sr-only">Assign to</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {ASSIGNMENT_TARGETS.map((t) => (
                <label
                  key={t}
                  className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2.5 text-sm ${target === t ? "border-brand bg-blue-50 text-ink" : "border-border"}`}
                >
                  <input type="radio" name="target" value={t} checked={target === t} onChange={() => setTarget(t)} className="size-4" />
                  {ASSIGNMENT_TARGET_LABELS[t]}
                </label>
              ))}
            </div>
          </fieldset>

          {target === "departments" && (
            <fieldset aria-describedby={errors.departmentIds ? "departmentIds-error" : undefined}>
              <legend className="mb-2 text-sm font-medium text-slate-700">Departments</legend>
              {departments.length === 0 ? (
                <p className="text-sm text-muted">No departments yet. Create departments first, or assign to selected employees.</p>
              ) : (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {departments.map((d) => (
                    <li key={d.id}>
                      <label className="flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-slate-50">
                        <input
                          type="checkbox"
                          name="departmentIds"
                          value={d.id}
                          checked={departmentIds.includes(d.id)}
                          onChange={() => setDepartmentIds((ids) => toggle(ids, d.id))}
                          className="size-4 rounded border-slate-300"
                        />
                        <span className="min-w-0 flex-1 truncate">{d.name}</span>
                        <span className="text-xs text-muted">{d.members}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
              <FieldError id="departmentIds-error" error={errors.departmentIds} />
            </fieldset>
          )}

          {target === "individuals" && (
            <div>
              <MemberPicker members={members} selected={memberIds} onChange={setMemberIds} />
              <FieldError id="memberIds-error" error={errors.memberIds} />
            </div>
          )}

          <p className="text-sm text-muted" aria-live="polite">
            {estimatedAssignees} {estimatedAssignees === 1 ? "person" : "people"} will be assigned
            {target === "departments" ? " (people who join these departments later can be added from the assignment page)" : ""}.
          </p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="3. Schedule and passing criteria" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <TextField name="assignedOn" type="date" label="Assignment date" state={state} defaultValue={today} hint="Employees are notified on this date." />
          <TextField name="dueOn" type="date" label="Completion deadline" state={state} defaultValue={defaultDue} />
          <TextField name="passPercentage" type="number" label="Passing percentage" state={state} defaultValue={String(defaultPassPercentage)} hint="Score needed to pass the final assessment." />
          <TextField name="maxAttempts" type="number" label="Assessment attempts allowed" state={state} defaultValue={String(defaultMaxAttempts)} hint="1 to 10." />
          <TextField name="timeLimitMinutes" type="number" label="Assessment time limit (minutes)" state={state} defaultValue="" hint="5 to 180, or blank for none." />
          <label className="flex items-start gap-3 sm:col-span-2">
            <input
              type="checkbox"
              name="certificateEnabled"
              checked={certificate}
              onChange={(e) => setCertificate(e.target.checked)}
              className="mt-0.5 size-4 rounded border-slate-300"
            />
            <span className="text-sm">
              <span className="font-medium text-ink">Issue a certificate on completion</span>
              <span className="block text-muted">Issued automatically when an employee completes the training, with an ID anyone can verify.</span>
            </span>
          </label>
        </CardBody>
      </Card>

      <div className="flex justify-end">
        <SubmitButton pendingText="Assigning…">Assign training</SubmitButton>
      </div>
    </form>
  );
}
