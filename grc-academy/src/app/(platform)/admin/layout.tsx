import { RoleLayout } from "@/components/dashboard/role-layout";

export default function Layout({ children }: LayoutProps<"/admin">) {
  return <RoleLayout role="super_admin">{children}</RoleLayout>;
}
