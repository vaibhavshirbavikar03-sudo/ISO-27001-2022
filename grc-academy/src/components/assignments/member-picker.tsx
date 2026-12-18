"use client";

import { useMemo, useState } from "react";
import { Input } from "@/components/ui";

export interface PickerMember {
  id: string;
  name: string;
  email: string;
  departmentId: string | null;
  departmentName: string | null;
}

const LIMIT = 100;

/**
 * Searchable employee checklist. Selected people stay submitted (hidden
 * inputs) even when a search hides them, so filtering never drops a choice.
 */
export function MemberPicker({
  members,
  selected,
  onChange,
  name = "memberIds",
}: {
  members: PickerMember[];
  selected: string[];
  onChange: (ids: string[]) => void;
  name?: string;
}) {
  const [query, setQuery] = useState("");
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? members.filter((m) => m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q) || (m.departmentName ?? "").toLowerCase().includes(q))
      : members;
  }, [members, query]);
  const shown = matches.slice(0, LIMIT);
  const hiddenSelected = selected.filter((id) => !shown.some((m) => m.id === id));

  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-slate-700">
        Employees <span className="font-normal text-muted">({selected.length} selected)</span>
      </legend>
      <label htmlFor={`${name}-search`} className="sr-only">
        Search employees
      </label>
      <Input id={`${name}-search`} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, email or department" />
      {hiddenSelected.map((id) => (
        <input key={id} type="hidden" name={name} value={id} />
      ))}
      <ul className="mt-2 max-h-72 divide-y divide-border overflow-y-auto rounded-md border border-border">
        {shown.length === 0 && <li className="px-3 py-3 text-sm text-muted">No employees match.</li>}
        {shown.map((m) => (
          <li key={m.id}>
            <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-slate-50">
              <input
                type="checkbox"
                name={name}
                value={m.id}
                checked={selected.includes(m.id)}
                onChange={() => onChange(selected.includes(m.id) ? selected.filter((x) => x !== m.id) : [...selected, m.id])}
                className="size-4 rounded border-slate-300"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink">{m.name}</span>
                <span className="block truncate text-xs text-muted">
                  {m.email}
                  {m.departmentName ? ` · ${m.departmentName}` : ""}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {matches.length > LIMIT && <p className="mt-1 text-xs text-muted">Showing the first {LIMIT} of {matches.length}. Search to narrow the list.</p>}
    </fieldset>
  );
}
