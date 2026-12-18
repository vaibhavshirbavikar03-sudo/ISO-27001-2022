import type { Metadata } from "next";
import { ModuleWorkspace } from "@/components/content/module-workspace";
import { requireContentScope } from "@/lib/content/access";
import { stringParam } from "@/lib/format";

export const metadata: Metadata = { title: "Training module" };

export default async function Page({ params, searchParams }: PageProps<"/admin/content/[moduleId]">) {
  const { scope } = await requireContentScope("admin");
  const [{ moduleId }, sp] = await Promise.all([params, searchParams]);
  return <ModuleWorkspace scope={scope} moduleId={moduleId} created={stringParam(sp.created) === "1"} />;
}
