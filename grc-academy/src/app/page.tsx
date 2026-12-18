import Link from "next/link";
import { Award, BookOpen, ChartColumn, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { buttonClasses } from "@/components/ui";

const FEATURES = [
  { icon: BookOpen, title: "Framework-based training", text: "Awareness programmes for ISO/IEC 27001, DPDP Act, GDPR, HIPAA, NIST CSF, PCI DSS and more." },
  { icon: ShieldCheck, title: "Built for multiple organizations", text: "Strict tenant isolation, role-based access and a full audit trail." },
  { icon: ChartColumn, title: "Assessments & reporting", text: "Automated scoring, completion tracking and management reports." },
  { icon: Award, title: "Verifiable certificates", text: "PDF certificates with a public verification reference." },
];

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <nav className="flex items-center gap-2">
            <Link href="/verify" className={buttonClasses("ghost", "sm", "hidden sm:inline-flex")}>Verify certificate</Link>
            <Link href="/login" className={buttonClasses("secondary", "sm")}>Sign in</Link>
          </nav>
        </div>
      </header>

      <main id="main" className="flex-1">
        <section className="bg-navy-950">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
            <h1 className="max-w-2xl text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Governance, Risk and Compliance awareness training for your whole organization
            </h1>
            <p className="mt-4 max-w-xl text-base text-navy-200">
              Assign framework-based training, run assessments, issue certificates and monitor completion — department by department.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/register" className={buttonClasses("primary", "lg")}>Register your organization</Link>
              <Link href="/login" className={buttonClasses("secondary", "lg", "border-transparent")}>Sign in</Link>
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-6 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title}>
              <Icon aria-hidden className="size-6 text-brand" />
              <h2 className="mt-3 text-sm font-semibold text-ink">{title}</h2>
              <p className="mt-1 text-sm text-muted">{text}</p>
            </div>
          ))}
        </section>

      </main>

      <footer className="border-t border-border">
        <div className="mx-auto max-w-6xl px-4 py-6 text-xs text-muted sm:px-6">
          Training content is general awareness material and is not legal advice or an official interpretation of any standard or regulation.
        </div>
      </footer>
    </div>
  );
}
