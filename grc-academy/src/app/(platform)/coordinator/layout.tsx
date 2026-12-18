import { RoleLayout } from "@/components/dashboard/role-layout";

export default function Layout({ children }: LayoutProps<"/coordinator">) {
  return <RoleLayout role="coordinator">{children}</RoleLayout>;
}
