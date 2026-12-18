import type { Metadata } from "next";
import { PlannedSection, sectionParams } from "@/components/dashboard/planned-section";
import { findNavItem } from "@/lib/navigation";

export function generateStaticParams() {
  return sectionParams("org_admin");
}

export async function generateMetadata({ params }: PageProps<"/org/[section]">): Promise<Metadata> {
  const { section } = await params;
  return { title: findNavItem("org_admin", section)?.label ?? "Not found" };
}

export default async function SectionPage({ params }: PageProps<"/org/[section]">) {
  const { section } = await params;
  return <PlannedSection role="org_admin" segment={section} />;
}
