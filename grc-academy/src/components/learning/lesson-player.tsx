"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock } from "lucide-react";
import { completeLesson, recordLessonTime, startLesson } from "@/actions/learning";
import { Alert, Button, buttonClasses } from "@/components/ui";
import { formatDuration, secondsRemaining } from "@/lib/learning/progress";

const HEARTBEAT_MS = 15_000;

/**
 * Tracks reading time for one lesson. The server measures time between
 * heartbeats (sent only while the tab is visible); the countdown shown here is
 * a local estimate that is corrected by every server response. Completion is
 * offered once the minimum time is reached and the learner has scrolled to the
 * end of the lesson — and the server re-checks the time when completing.
 */
export function LessonPlayer({
  lessonId,
  minSeconds,
  initiallyCompleted,
  moduleHref,
  lessonHref,
  nextLessonId,
  children,
}: {
  lessonId: string;
  minSeconds: number;
  initiallyCompleted: boolean;
  moduleHref: string;
  /** Builds the URL of another lesson in the same module. */
  lessonHref: string;
  /** Next lesson in the module, shown once this one is complete. */
  nextLessonId: string | null;
  children: ReactNode;
}) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [spent, setSpent] = useState(0);
  const [completed, setCompleted] = useState(initiallyCompleted);
  const [reachedEnd, setReachedEnd] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);

  // Open the lesson on the server, then send heartbeats while visible.
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    const beat = async () => {
      if (document.visibilityState !== "visible") return;
      const r = await recordLessonTime(lessonId);
      if (!cancelled && r.ok && r.secondsSpent != null) setSpent(r.secondsSpent);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void beat();
    };
    void startLesson(lessonId).then((r) => {
      if (cancelled) return;
      if (!r.ok) {
        setError(r.error ?? "This lesson could not be opened.");
        return;
      }
      setSpent(r.secondsSpent ?? 0);
      if (r.completed) setCompleted(true);
      setReady(true);
      timer = setInterval(beat, HEARTBEAT_MS);
      document.addEventListener("visibilitychange", onVisible);
    });
    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [lessonId]);

  // Local one-second tick for the countdown (visible tab only).
  useEffect(() => {
    if (!ready || completed) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") setSpent((s) => s + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [ready, completed]);

  // The end of the lesson must have been on screen.
  useEffect(() => {
    const el = endRef.current;
    if (!el || reachedEnd) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setReachedEnd(true);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [reachedEnd]);

  const remaining = secondsRemaining(minSeconds, spent);
  const canComplete = ready && !completed && remaining === 0 && reachedEnd;
  const nextHref = nextLessonId ? `${lessonHref}/${nextLessonId}` : moduleHref;

  const onComplete = () => {
    setError(null);
    startTransition(async () => {
      const r = await completeLesson(lessonId);
      if (!r.ok) {
        setError(r.error ?? "The lesson could not be completed.");
        // Resync the time with the server.
        const t = await recordLessonTime(lessonId);
        if (t.ok && t.secondsSpent != null) setSpent(t.secondsSpent);
        return;
      }
      setCompleted(true);
      router.push(r.nextLessonId ? `${lessonHref}/${r.nextLessonId}` : `${moduleHref}?done=1`);
    });
  };

  return (
    <>
      {children}
      <div ref={endRef} aria-hidden className="h-px" />

      <div className="sticky bottom-0 z-10 -mx-4 mt-6 border-t border-border bg-white/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-lg sm:border">
        {error && (
          <Alert tone="danger" className="mb-3">
            {error}
          </Alert>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {completed ? (
            <p className="flex items-center gap-2 text-sm font-medium text-emerald-700">
              <CheckCircle2 aria-hidden className="size-4" /> Lesson completed
            </p>
          ) : (
            <p className="flex items-center gap-2 text-sm text-muted" aria-live="polite">
              <Clock aria-hidden className="size-4" />
              {!ready
                ? "Opening lesson…"
                : remaining > 0
                  ? `Keep reading: ${formatDuration(remaining)} remaining`
                  : reachedEnd
                    ? "You can now complete this lesson."
                    : "Scroll to the end of the lesson to continue."}
            </p>
          )}
          {completed ? (
            <Link href={nextHref} className={buttonClasses("primary")}>
              {nextLessonId ? "Next lesson" : "Back to module"}
            </Link>
          ) : (
            <Button type="button" onClick={onComplete} disabled={!canComplete} loading={pending}>
              Complete lesson
            </Button>
          )}
        </div>
      </div>
    </>
  );
}
