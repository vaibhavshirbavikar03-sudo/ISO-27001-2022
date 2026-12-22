import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { SetPasswordForm } from "@/components/auth/set-password-form";
import { requireSession } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Set your password" };

async function Content() {
  const session = await requireSession();
  return (
    <AuthCard title="Set your password" description={`Signed in as ${session.profile.email}. Choose a password to secure your account.`}>
      <SetPasswordForm />
    </AuthCard>
  );
}

export default function SetPasswordPage() {
  return (
    <Suspense>
      <Content />
    </Suspense>
  );
}
