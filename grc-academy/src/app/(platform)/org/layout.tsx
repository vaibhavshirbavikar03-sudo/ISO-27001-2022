import { RoleLayout } from "@/components/dashboard/role-layout";

export default function Layout({ children }: LayoutProps<"/org">) {
  return <RoleLayout role="org_admin">{children}</RoleLayout>;
}
