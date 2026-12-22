"use client";

import { Button } from "@/components/ui";

// Generic message only: error details are never shown to end users.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <h1 className="text-2xl font-semibold text-ink">Something went wrong</h1>
      <p className="mt-2 text-sm text-muted">An unexpected error occurred. Please try again.</p>
      <Button variant="secondary" className="mt-6" onClick={reset}>Try again</Button>
    </main>
  );
}
