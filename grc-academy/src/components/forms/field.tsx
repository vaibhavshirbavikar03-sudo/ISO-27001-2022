import type { ReactNode } from "react";
import { FormField, Input, Select, Textarea } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";

/**
 * Inputs wired to a server action's state: error message, aria-describedby,
 * and the previously submitted value (so React's post-action form reset
 * keeps what the user typed).
 */
interface BaseProps {
  name: string;
  label: ReactNode;
  state: ActionState;
  hint?: ReactNode;
  defaultValue?: string | null;
  id?: string;
}

function describedBy(id: string, error?: string, hint?: ReactNode) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined;
}

export function TextField({
  name,
  label,
  state,
  hint,
  defaultValue,
  id = name,
  type = "text",
  autoComplete,
  required,
  disabled,
  echo = true,
}: BaseProps & { type?: string; autoComplete?: string; required?: boolean; disabled?: boolean; echo?: boolean }) {
  const error = state.fieldErrors?.[name];
  const value = echo ? (state.values?.[name] ?? defaultValue ?? "") : undefined;
  return (
    <FormField id={id} label={label} error={error} hint={hint}>
      <Input
        id={id}
        name={name}
        type={type}
        autoComplete={autoComplete}
        required={required}
        disabled={disabled}
        defaultValue={value}
        invalid={!!error}
        aria-describedby={describedBy(id, error, hint)}
      />
    </FormField>
  );
}

export function SelectField({
  name,
  label,
  state,
  hint,
  defaultValue,
  id = name,
  options,
  placeholder = "Select…",
  allowEmpty = false,
}: BaseProps & { options: readonly { value: string; label: string }[]; placeholder?: string; allowEmpty?: boolean }) {
  const error = state.fieldErrors?.[name];
  const value = state.values?.[name] ?? defaultValue ?? "";
  return (
    <FormField id={id} label={label} error={error} hint={hint}>
      <Select id={id} name={name} defaultValue={value} invalid={!!error} aria-describedby={describedBy(id, error, hint)}>
        <option value="" disabled={!allowEmpty}>
          {placeholder}
        </option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </FormField>
  );
}

export function TextAreaField({ name, label, state, hint, defaultValue, id = name, rows = 3 }: BaseProps & { rows?: number }) {
  const error = state.fieldErrors?.[name];
  return (
    <FormField id={id} label={label} error={error} hint={hint}>
      <Textarea
        id={id}
        name={name}
        rows={rows}
        defaultValue={state.values?.[name] ?? defaultValue ?? ""}
        invalid={!!error}
        aria-describedby={describedBy(id, error, hint)}
      />
    </FormField>
  );
}
