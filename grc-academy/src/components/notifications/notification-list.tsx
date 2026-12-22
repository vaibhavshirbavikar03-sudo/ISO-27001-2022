import Link from "next/link";
import { Bell } from "lucide-react";
import { markNotificationsRead } from "@/actions/notifications";
import { ConfirmActionButton } from "@/components/forms/confirm-action-button";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

const TYPE_LABELS: Record<string, { label: string; tone: "info" | "warning" | "neutral" | "danger" }> = {
  assignment_new: { label: "New training", tone: "info" },
  assignment_due_soon: { label: "Due soon", tone: "warning" },
  assignment_overdue: { label: "Overdue", tone: "danger" },
  assignment_reminder: { label: "Reminder", tone: "warning" },
  assignment_cancelled: { label: "Cancelled", tone: "neutral" },
  assessment_completed: { label: "Assessment", tone: "info" },
  certificate_issued: { label: "Certificate", tone: "info" },
};

/**
 * The caller's in-app notifications (RLS: own rows only). Links are stored as
 * app-relative paths and validated by the database, so they cannot point
 * off-site.
 */
export async function NotificationList() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .select("id, type, title, body, link, read_at, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("Failed to load notifications");
  const unread = (data ?? []).filter((n) => !n.read_at).length;

  return (
    <>
      <PageHeader
        title="Notifications"
        description={unread ? `${unread} unread` : "You're all caught up."}
        actions={unread ? <ConfirmActionButton action={markNotificationsRead} fields={{}} label="Mark all as read" variant="secondary" /> : undefined}
      />
      <Card>
        {data?.length ? (
          <ul className="divide-y divide-border">
            {data.map((n) => {
              const t = TYPE_LABELS[n.type] ?? { label: n.type, tone: "neutral" as const };
              const safeLink = n.link && n.link.startsWith("/") && !n.link.startsWith("//") ? n.link : null;
              return (
                <li key={n.id} className={`flex flex-wrap items-start gap-x-4 gap-y-2 px-5 py-4 ${n.read_at ? "" : "bg-blue-50/40"}`}>
                  <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-brand"}`} />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <Badge tone={t.tone}>{t.label}</Badge>
                      <span className={`text-sm ${n.read_at ? "text-slate-700" : "font-semibold text-ink"}`}>{n.title}</span>
                      {!n.read_at && <span className="sr-only">(unread)</span>}
                    </p>
                    {n.body && <p className="mt-1 text-sm text-muted">{n.body}</p>}
                    <p className="mt-1 text-xs text-muted">
                      <time dateTime={n.created_at}>{formatDateTime(n.created_at)}</time>
                      {safeLink && (
                        <>
                          {" · "}
                          <Link href={safeLink} className="font-medium text-brand hover:underline">
                            Open
                          </Link>
                        </>
                      )}
                    </p>
                  </div>
                  {!n.read_at && <ConfirmActionButton action={markNotificationsRead} fields={{ id: n.id }} label="Mark read" variant="ghost" />}
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState icon={<Bell aria-hidden className="size-6" />} title="No notifications" description="Training assignments, reminders and deadlines appear here." />
        )}
      </Card>
    </>
  );
}
