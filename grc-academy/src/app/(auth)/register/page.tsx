import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { RegisterForm } from "@/components/auth/register-form";
import { Alert } from "@/components/ui";
import { publicSettings } from "@/lib/queries/settings";

export const metadata: Metadata = { title: "Register organization" };

/** Registration can be closed by the platform administrator (Settings); the action and database check it too. */
async function RegistrationGate() {
  const { registrationOpen, supportEmail } = await publicSettings();
  if (registrationOpen) return <RegisterForm />;
  return (
    <div className="space-y-4">
      <Alert tone="info" title="Registration is closed">
        New organizations cannot register at the moment.
        {supportEmail ? (
          <>
            {" "}
            Contact <a href={`mailto:${supportEmail}`} className="font-medium underline">{supportEmail}</a> to request access.
          </>
        ) : null}
      </Alert>
      <Link href="/login" className="text-sm font-medium text-brand hover:underline">
        Back to sign in
      </Link>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <AuthCard
      title="Register your organization"
      description="Create your organization workspace and its first administrator account. Employees are invited by your administrator."
    >
      <Suspense>
        <RegistrationGate />
      </Suspense>
    </AuthCard>
  );
}
