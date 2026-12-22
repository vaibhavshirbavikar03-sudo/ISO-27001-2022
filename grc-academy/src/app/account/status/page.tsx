import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signOut } from "@/actions/auth";
import { SubmitButton } from "@/components/forms/submit-button";
import { Alert } from "@/components/ui";
import { homePathFor } from "@/lib/auth/access";
import { requireSession } from "@/lib/auth/guards";
import { publicSettings } from "@/lib/queries/settings";

export const metadata: Metadata = { title: "Account status" };

async function Content() {
  const { access, profile } = await requireSession();
  if (access.kind === "super_admin" || access.kind === "member") redirect(homePathFor(access));
  const { supportEmail } = await publicSettings();

  const orgName = "membership" in access ? access.membership.organization.name : null;
  const { title, body, tone } =
    access.kind === "org_pending"
      ? {
          title: "Your organization is awaiting approval",
          body: `${orgName} has been registered and is being reviewed by the GRC Academy platform administrator. You will be able to set up departments, employees and training once it is activated.`,
          tone: "info" as const,
        }
      : access.kind === "org_suspended"
        ? {
            title: "Your organization's access is suspended",
            body: `Access for ${orgName} is currently suspended. Please contact the GRC Academy platform administrator.`,
            tone: "warning" as const,
          }
        : {
            title: "No active organization",
            body: "Your account is not an active member of any organization. If you believe this is a mistake, contact your organization administrator.",
            tone: "warning" as const,
          };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
        <p className="mt-1.5 text-sm text-muted">Signed in as {profile.email}</p>
      </div>
      <Alert tone={tone}>{body}</Alert>
      {supportEmail && (
        <p className="text-sm text-muted">
          Questions? Contact <a href={`mailto:${supportEmail}`} className="font-medium text-brand hover:underline">{supportEmail}</a>.
        </p>
      )}
      <form action={signOut}>
        <SubmitButton variant="secondary">Sign out</SubmitButton>
      </form>
    </div>
  );
}

export default function AccountStatusPage() {
  return (
    <Suspense>
      <Content />
    </Suspense>
  );
}
