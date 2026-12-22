import type { Metadata } from "next";
import Link from "next/link";
import { ImportForm } from "@/components/org/import-form";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Import employees" };

export default async function ImportEmployeesPage() {
  await requireOrgRole(["org_admin"]);
  return (
    <>
      <PageHeader
        title="Import employees"
        description="Add many employees at once from a CSV file. Each new person receives an invitation email."
        actions={<Link href="/org/employees" className="text-sm font-medium text-brand hover:underline">Back to employees</Link>}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card>
          <CardBody>
            <ImportForm />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="File format" />
          <CardBody className="space-y-3 text-sm text-slate-700">
            <p>The first row must contain column headings. Required: <code>full_name</code>, <code>email</code>.</p>
            <p>Optional: <code>department</code> (must match an existing department name), <code>role</code> (employee, coordinator or admin; default employee), <code>employee_code</code>, <code>job_title</code>.</p>
            <pre className="overflow-x-auto rounded-md bg-slate-50 p-3 text-xs">{`full_name,email,department,role,employee_code
Asha Rao,asha.rao@company.com,Finance,employee,E-1001
Dev Patel,dev.patel@company.com,IT,coordinator,E-1002`}</pre>
            <p className="text-muted">Rows that fail validation are reported and skipped; valid rows are still imported.</p>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
