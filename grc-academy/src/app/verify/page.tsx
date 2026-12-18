import type { Metadata } from "next";
import { Logo } from "@/components/layout/logo";
import { Button, Card, FormField, Input } from "@/components/ui";

export const metadata: Metadata = { title: "Verify certificate" };

export default function VerifyPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-border bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center px-4 sm:px-6">
          <Logo />
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-xl flex-1 px-4 py-12 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Verify a certificate</h1>
        <p className="mt-1.5 text-sm text-muted">
          Enter the verification reference printed on the certificate. Only the details needed to confirm authenticity are shown.
        </p>
        <Card className="mt-6 p-5">
          <form className="space-y-4" aria-describedby="verify-status">
            <FormField id="reference" label="Verification reference" hint="For example: GRC-2026-7KQ4M9">
              <Input id="reference" name="reference" autoComplete="off" disabled />
            </FormField>
            <Button type="submit" disabled className="w-full">Verify</Button>
            <p id="verify-status" className="text-xs text-muted">Certificate verification becomes available in Phase 8.</p>
          </form>
        </Card>
      </main>
    </div>
  );
}
