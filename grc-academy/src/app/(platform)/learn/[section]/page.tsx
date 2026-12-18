import type { Metadata } from "next";
import { PlannedSection, sectionParams } from "@/components/dashboard/planned-section";
import { findNavItem } from "@/lib/navigation";

export function generateStaticParams() {
  return sectionParams("employee");
}

export async function generateMetadata({ params }: PageProps<"/learn/[section]">): Promise<Metadata> {
  const { section } = await params;
  return { title: findNavItem("employee", section)?.label ?? "Not found" };
}

export default async function SectionPage({ params }: PageProps<"/learn/[section]">) {
  const { section } = await params;
  return <PlannedSection role="employee" segment={section} />;
}
