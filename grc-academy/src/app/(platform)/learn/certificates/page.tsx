import type { Metadata } from "next";
import Link from "next/link";
import { Award, Download } from "lucide-react";
import { Badge, buttonClasses, Card, EmptyState, PageHeader } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { CERTIFICATE_DISCLAIMER } from "@/lib/pdf/certificate-text";
import { myCertificates } from "@/lib/queries/certificates";
import { requireLearner } from "@/lib/queries/learning";
import { formatScore } from "@/lib/validation/questions";

export const metadata: Metadata = { title: "Certificates" };

export default async function MyCertificatesPage() {
  const { profile } = await requireLearner();
  const certs = await myCertificates(profile.id);
  return (
    <>
      <PageHeader title="Certificates" description="Certificates for training you have completed. Each has an ID anyone can verify." />
      {certs.length ? (
        <ul className="grid gap-4 lg:grid-cols-2">
          {certs.map((c) => (
            <li key={c.id}>
              <Card className="flex h-full flex-col p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="min-w-0 text-base font-semibold text-ink">{c.trainingTitle}</p>
                  {c.status === "valid" ? <Badge tone="success">Valid</Badge> : <Badge tone="danger">Revoked</Badge>}
                </div>
                {c.frameworkName && (
                  <p className="mt-1 text-sm text-muted">
                    {c.frameworkName}
                    {c.frameworkVersion ? ` (${c.frameworkVersion})` : ""}
                  </p>
                )}
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-xs text-muted">Completed</dt>
                    <dd className="text-ink">{formatDate(c.completedAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Score</dt>
                    <dd className="tabular-nums text-ink">{c.scorePercent === null ? "No assessment" : formatScore(c.scorePercent)}</dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-xs text-muted">Certificate ID</dt>
                    <dd className="font-mono text-ink">{c.certificateNo}</dd>
                  </div>
                </dl>
                {c.status === "revoked" && <p className="mt-3 text-sm text-red-700">Revoked on {formatDate(c.revokedAt)} by your organization.</p>}
                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                  <a href={`/api/certificates/${c.id}`} className={buttonClasses("primary", "sm")}>
                    <Download aria-hidden className="size-4" /> Download PDF
                  </a>
                  <Link href={`/verify?ref=${encodeURIComponent(c.certificateNo)}`} className={buttonClasses("secondary", "sm")}>
                    Verification page
                  </Link>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      ) : (
        <Card>
          <EmptyState
            icon={<Award aria-hidden className="size-6" />}
            title="No certificates yet"
            description="When you complete training that offers a certificate (including passing its assessment), it appears here."
          />
        </Card>
      )}
      <p className="mt-6 text-xs text-muted">{CERTIFICATE_DISCLAIMER}</p>
    </>
  );
}
