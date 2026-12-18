import type { Metadata } from "next";
import { NotificationList } from "@/components/notifications/notification-list";
import { requireOrgRole } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  await requireOrgRole(["coordinator"]);
  return <NotificationList />;
}
