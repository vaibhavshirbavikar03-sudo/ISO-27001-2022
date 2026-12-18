import type { Metadata } from "next";
import { PlannedSection, sectionParams } from "@/components/dashboard/planned-section";
import { findNavItem } from "@/lib/navigation";

export function generateStaticParams() {
  return sectionParams("coordinator");
}

export async function generateMetadata({ params }: PageProps<"/coordinator/[section]">): Promise<Metadata> {
  const { section } = await params;
  return { title: findNavItem("coordinator", section)?.label ?? "Not found" };
}

export default async function SectionPage({ params }: PageProps<"/coordinator/[section]">) {
  const { section } = await params;
  return <PlannedSection role="coordinator" segment={section} />;
}
