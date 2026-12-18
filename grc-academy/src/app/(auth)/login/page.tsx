import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <AuthCard
      title="Sign in"
      description="Access your organization's training workspace."
      footer={
        <>
          New organization? <Link href="/register" className="font-medium text-brand hover:underline">Register here</Link>
        </>
      }
    >
      <LoginForm />
    </AuthCard>
  );
}
