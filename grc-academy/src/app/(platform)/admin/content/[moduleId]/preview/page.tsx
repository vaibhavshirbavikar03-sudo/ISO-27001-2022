import type { Metadata } from "next";
import { ModulePreview } from "@/components/content/module-preview";
import { requireSuperAdmin } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Preview" };

export default async function Page({ params }: PageProps<"/admin/content/[moduleId]/preview">) {
  await requireSuperAdmin();
  const { moduleId } = await params;
  return <ModulePreview moduleId={moduleId} backHref={`/admin/content/${moduleId}`} backLabel="Back to module" />;
}
