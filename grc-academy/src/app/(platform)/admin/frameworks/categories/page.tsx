import type { Metadata } from "next";
import Link from "next/link";
import { deleteCategory } from "@/actions/frameworks";
import { ConfirmActionButton } from "@/components/forms/confirm-action-button";
import { CategoryForm } from "@/components/frameworks/category-form";
import { Card, CardBody, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Framework categories" };

export default async function CategoriesPage() {
  await requireSuperAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("framework_categories")
    .select("id, name, description, sort_order, frameworks(count)")
    .order("sort_order")
    .order("name");
  if (error) throw new Error("Failed to load categories");

  return (
    <>
      <PageHeader
        title="Framework categories"
        description="Group frameworks in the catalog shown to organizations."
        actions={<Link href="/admin/frameworks" className="text-sm font-medium text-brand hover:underline">Back to library</Link>}
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          {data && data.length > 0 ? (
            data.map((c) => (
              <Card key={c.id}>
                <CardHeader
                  title={c.name}
                  description={`${c.frameworks[0]?.count ?? 0} framework(s)`}
                  action={
                    <ConfirmActionButton action={deleteCategory} fields={{ id: c.id }} label="Delete" variant="ghost" confirm={`Delete the ${c.name} category?`} />
                  }
                />
                <CardBody>
                  <CategoryForm defaults={{ id: c.id, name: c.name, description: c.description, sortOrder: c.sort_order }} />
                </CardBody>
              </Card>
            ))
          ) : (
            <Card>
              <EmptyState title="No categories yet" description="Create the first category using the form." />
            </Card>
          )}
        </div>
        <Card className="self-start">
          <CardHeader title="New category" />
          <CardBody>
            <CategoryForm />
          </CardBody>
        </Card>
      </div>
    </>
  );
}
