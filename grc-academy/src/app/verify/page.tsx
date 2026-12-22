import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckCircle2, ShieldAlert, XCircle } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { Alert, Button, Card, FormField, Input } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { CERTIFICATE_DISCLAIMER } from "@/lib/pdf/certificate-text";
import { verifyReference, type VerifyOutcome } from "@/lib/queries/verify";

export const metadata: Metadata = { title: "Verify certificate" };

/**
 * Public certificate verification. The reference comes from the form or the
 * QR code (?ref=). Only details needed to confirm authenticity are shown.
 */
export default function VerifyPage({ searchParams }: PageProps<"/verify">) {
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
          Enter the certificate ID printed on the certificate, or scan its QR code. Only the details needed to confirm authenticity are shown.
        </p>
        <Suspense fallback={<Card className="mt-6 h-40 p-5" aria-busy="true" />}>
          <VerifyBody searchParams={searchParams} />
        </Suspense>
        <p className="mt-8 text-xs text-muted">{CERTIFICATE_DISCLAIMER}</p>
      </main>
    </div>
  );
}

async function VerifyBody({ searchParams }: { searchParams: PageProps<"/verify">["searchParams"] }) {
  const sp = await searchParams;
  const raw = typeof sp.ref === "string" ? sp.ref.trim() : "";
  const outcome: VerifyOutcome | null = raw ? await verifyReference(raw) : null;
  return (
    <>
        <Card className="mt-6 p-5">
          <form method="get" className="space-y-4">
            <FormField id="ref" label="Certificate ID" hint="For example: GRC-2026-7KQ4M-9XWPA">
              <Input id="ref" name="ref" autoComplete="off" spellCheck={false} defaultValue={raw} maxLength={64} required />
            </FormField>
            <Button type="submit" className="w-full">
              Verify
            </Button>
          </form>
        </Card>

        {outcome && (
          <section aria-live="polite" aria-label="Verification result" className="mt-6">
            {outcome.kind === "invalid" && (
              <Alert tone="warning" title="Check the certificate ID">
                That is not a valid certificate ID. It has the form GRC-YYYY-XXXXX-XXXXX.
              </Alert>
            )}
            {outcome.kind === "rate_limited" && <Alert tone="warning" title="Too many checks">Please wait a few minutes and try again.</Alert>}
            {outcome.kind === "not_found" && (
              <Alert tone="danger" title="No certificate found">
                No certificate has this ID. Check it against the document; if it was typed correctly, the certificate is not genuine.
              </Alert>
            )}
            {outcome.kind === "found" && <Result c={outcome.certificate} />}
          </section>
        )}
    </>
  );
}

function Result({ c }: { c: Extract<VerifyOutcome, { kind: "found" }>["certificate"] }) {
  const valid = c.status === "valid";
  return (
    <Card className="overflow-hidden">
      <div className={`flex items-center gap-3 px-5 py-4 ${valid ? "bg-emerald-50 text-emerald-900" : "bg-red-50 text-red-900"}`}>
        {valid ? <CheckCircle2 aria-hidden className="size-6" /> : <XCircle aria-hidden className="size-6" />}
        <div>
          <p className="font-semibold">{valid ? "Valid certificate" : "Revoked certificate"}</p>
          <p className="text-sm">{valid ? "This certificate was issued by GRC Academy and has not been revoked." : `Revoked on ${formatDate(c.revokedAt)}. It should not be relied on.`}</p>
        </div>
      </div>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 px-5 py-4 text-sm sm:grid-cols-[auto_1fr]">
        <dt className="text-muted">Certificate ID</dt>
        <dd className="font-mono font-medium text-ink">{c.certificateNo}</dd>
        <dt className="text-muted">Issued to</dt>
        <dd className="font-medium text-ink">{c.holderName}</dd>
        <dt className="text-muted">Organization</dt>
        <dd className="text-ink">{c.organizationName}</dd>
        <dt className="text-muted">Training</dt>
        <dd className="text-ink">{c.trainingTitle}</dd>
        {c.frameworkName && (
          <>
            <dt className="text-muted">Framework</dt>
            <dd className="text-ink">
              {c.frameworkName}
              {c.frameworkVersion ? ` (${c.frameworkVersion})` : ""}
            </dd>
          </>
        )}
        <dt className="text-muted">Completed</dt>
        <dd className="text-ink">{formatDate(c.completedAt)}</dd>
        <dt className="text-muted">Issued</dt>
        <dd className="text-ink">{formatDate(c.issuedAt)}</dd>
      </dl>
      {!valid && (
        <p className="flex items-center gap-2 border-t border-border px-5 py-3 text-xs text-muted">
          <ShieldAlert aria-hidden className="size-4" /> Contact the issuing organization for details.
        </p>
      )}
    </Card>
  );
}
