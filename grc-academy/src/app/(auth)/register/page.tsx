import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata: Metadata = { title: "Register organization" };

export default function RegisterPage() {
  return (
    <AuthCard
      title="Register your organization"
      description="Create your organization workspace and its first administrator account. Employees are invited by your administrator."
    >
      <RegisterForm />
    </AuthCard>
  );
}
