import type { Metadata } from "next";
import { NotificationList } from "@/components/notifications/notification-list";
import { requireLearner } from "@/lib/queries/learning";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  await requireLearner();
  return <NotificationList />;
}
