"use client";

import { useActionState } from "react";
import { importEmployees, type ImportState } from "@/actions/employees";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { Badge, FormField, Input, Table, TBody, TD, TH, THead, TR } from "@/components/ui";

const initial: ImportState = { status: "idle" };

export function ImportForm() {
  const [state, action] = useActionState(importEmployees, initial);
  return (
    <div className="space-y-6">
      <form action={action} className="space-y-4">
        <FormMessage state={state} />
        <FormField id="file" label="CSV file" hint="Maximum 500 rows and 256 KB. Invitations are emailed to new users.">
          <Input id="file" name="file" type="file" accept=".csv,text/csv" required className="h-auto py-2" />
        </FormField>
        <SubmitButton pendingText="Importing…">Import employees</SubmitButton>
      </form>

      {state.results && state.results.length > 0 && (
        <div className="rounded-lg border border-border">
          <Table caption="Import results">
            <THead>
              <TR>
                <TH>Line</TH>
                <TH>Email</TH>
                <TH>Result</TH>
                <TH>Details</TH>
              </TR>
            </THead>
            <TBody>
              {state.results.map((r) => (
                <TR key={r.line}>
                  <TD className="tabular-nums">{r.line}</TD>
                  <TD>{r.email || "—"}</TD>
                  <TD>
                    {r.outcome === "error" ? <Badge tone="danger">Failed</Badge> : <Badge tone="success">{r.outcome === "invited" ? "Invited" : "Added"}</Badge>}
                  </TD>
                  <TD className="whitespace-normal">{r.message ?? ""}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      )}
    </div>
  );
}
