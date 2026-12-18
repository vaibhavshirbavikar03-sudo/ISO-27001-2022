import type { Metadata } from "next";
import Link from "next/link";
import { EmployeeForm } from "@/components/org/employee-form";
import { Card, CardBody, PageHeader } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";
import { departmentOptions } from "@/lib/queries/organization";

export const metadata: Metadata = { title: "Add employee" };

export default async function NewEmployeePage() {
  const ctx = await requireOrgRole(["org_admin"]);
  const departments = await departmentOptions(ctx.organizationId);
  return (
    <>
      <PageHeader
        title="Add employee"
        description="The employee receives an email invitation to set their password."
        actions={<Link href="/org/employees" className="text-sm font-medium text-brand hover:underline">Back to employees</Link>}
      />
      <Card className="max-w-3xl">
        <CardBody>
          <EmployeeForm departments={departments} />
        </CardBody>
      </Card>
    </>
  );
}
