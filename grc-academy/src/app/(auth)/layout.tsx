import { CheckCircle2 } from "lucide-react";
import { Logo } from "@/components/layout/logo";

const POINTS = [
  "Pre-built awareness training for leading GRC frameworks",
  "Department-wise assignment and completion tracking",
  "Online assessments with verifiable certificates",
];

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="hidden flex-col justify-between bg-navy-950 p-10 text-navy-100 lg:flex">
        <Logo inverted />
        <div>
          <h2 className="text-2xl font-semibold leading-snug text-white">Compliance awareness, managed in one place.</h2>
          <ul className="mt-6 space-y-3">
            {POINTS.map((p) => (
              <li key={p} className="flex items-start gap-3 text-sm">
                <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-blue-400" />
                {p}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-navy-400">© GRC Academy</p>
      </aside>
      <main id="main" className="flex flex-col bg-white">
        <div className="px-6 pt-6 lg:hidden">
          <Logo />
        </div>
        <div className="mx-auto flex w-full max-w-lg flex-1 items-center px-6 py-10">{children}</div>
      </main>
    </div>
  );
}
