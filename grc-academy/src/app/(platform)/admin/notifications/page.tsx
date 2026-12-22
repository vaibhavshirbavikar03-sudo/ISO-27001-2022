import type { Metadata } from "next";
import { NotificationList } from "@/components/notifications/notification-list";
import { requireSuperAdmin } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  await requireSuperAdmin();
  return <NotificationList />;
}
