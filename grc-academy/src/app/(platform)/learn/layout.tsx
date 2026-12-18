import { RoleLayout } from "@/components/dashboard/role-layout";

export default function Layout({ children }: LayoutProps<"/learn">) {
  return (
    <RoleLayout role="employee" allow={["coordinator", "org_admin"]}>
      {children}
    </RoleLayout>
  );
}
