import type { Metadata } from "next";
import { PlannedSection, sectionParams } from "@/components/dashboard/planned-section";
import { findNavItem } from "@/lib/navigation";

export function generateStaticParams() {
  return sectionParams("super_admin");
}

export async function generateMetadata({ params }: PageProps<"/admin/[section]">): Promise<Metadata> {
  const { section } = await params;
  return { title: findNavItem("super_admin", section)?.label ?? "Not found" };
}

export default async function SectionPage({ params }: PageProps<"/admin/[section]">) {
  const { section } = await params;
  return <PlannedSection role="super_admin" segment={section} />;
}
