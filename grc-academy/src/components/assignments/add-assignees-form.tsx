"use client";

import { useActionState, useState } from "react";
import { addAssignees } from "@/actions/assignments";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialActionState } from "@/lib/action-state";
import { MemberPicker, type PickerMember } from "./member-picker";

export function AddAssigneesForm({
  assignmentId,
  departments,
  members,
}: {
  assignmentId: string;
  departments: { id: string; name: string }[];
  members: PickerMember[];
}) {
  const [departmentIds, setDepartmentIds] = useState<string[]>([]);
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [state, action] = useActionState(async (prev: Parameters<typeof addAssignees>[0], fd: FormData) => {
    const result = await addAssignees(prev, fd);
    if (result.status === "success") {
      setDepartmentIds([]);
      setMemberIds([]);
    }
    return result;
  }, initialActionState);

  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <input type="hidden" name="id" value={assignmentId} />
      {departments.length > 0 && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-700">Departments</legend>
          <p className="mb-2 text-xs text-muted">Adds everyone currently in the department who is not yet assigned.</p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {departments.map((d) => (
              <li key={d.id}>
                <label className="flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-slate-50">
                  <input
                    type="checkbox"
                    name="departmentIds"
                    value={d.id}
                    checked={departmentIds.includes(d.id)}
                    onChange={() => setDepartmentIds((ids) => (ids.includes(d.id) ? ids.filter((x) => x !== d.id) : [...ids, d.id]))}
                    className="size-4 rounded border-slate-300"
                  />
                  <span className="truncate">{d.name}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}
      {members.length > 0 ? (
        <MemberPicker members={members} selected={memberIds} onChange={setMemberIds} />
      ) : (
        <p className="text-sm text-muted">Every active employee is already assigned.</p>
      )}
      <SubmitButton pendingText="Adding…" variant="secondary" disabled={departmentIds.length + memberIds.length === 0}>
        Add to assignment
      </SubmitButton>
    </form>
  );
}
