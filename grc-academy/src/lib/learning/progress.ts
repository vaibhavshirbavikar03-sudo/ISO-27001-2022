/**
 * Pure progress calculations for the learner portal, mirroring the database
 * rules (lessons in order; policies need an acknowledgement).
 */
/** Text recorded with every policy acknowledgement. */
export const ACKNOWLEDGEMENT_STATEMENT = "I have read and understood this policy and agree to follow it.";

export interface LessonRef {
  id: string;
  moduleId: string;
  title: string;
  sortOrder: number;
  minSeconds: number;
}

export interface ModuleProgress {
  moduleId: string;
  lessons: (LessonRef & { completed: boolean; secondsSpent: number; started: boolean; unlocked: boolean })[];
  completedLessons: number;
  isPolicy: boolean;
  acknowledged: boolean;
  /** All lessons done and, for policies, acknowledged. */
  done: boolean;
  /** First lesson not yet completed, if any. */
  nextLessonId: string | null;
  /** Steps done / total steps (lessons + acknowledgement), 0–100. */
  percent: number;
}

export function orderLessons<T extends { sortOrder: number; id: string }>(lessons: readonly T[]): T[] {
  return [...lessons].sort((a, b) => a.sortOrder - b.sortOrder || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export function moduleProgress(
  moduleId: string,
  isPolicy: boolean,
  lessons: readonly LessonRef[],
  progress: ReadonlyMap<string, { completed: boolean; secondsSpent: number }>,
  acknowledged: boolean,
): ModuleProgress {
  let unlocked = true;
  const ordered = orderLessons(lessons.filter((l) => l.moduleId === moduleId)).map((l) => {
    const p = progress.get(l.id);
    const row = { ...l, completed: Boolean(p?.completed), secondsSpent: p?.secondsSpent ?? 0, started: Boolean(p), unlocked };
    if (!row.completed) unlocked = false;
    return row;
  });
  const completedLessons = ordered.filter((l) => l.completed).length;
  const allLessons = ordered.length > 0 && completedLessons === ordered.length;
  const steps = ordered.length + (isPolicy ? 1 : 0);
  const doneSteps = completedLessons + (isPolicy && acknowledged ? 1 : 0);
  return {
    moduleId,
    lessons: ordered,
    completedLessons,
    isPolicy,
    acknowledged,
    done: allLessons && (!isPolicy || acknowledged),
    nextLessonId: ordered.find((l) => !l.completed)?.id ?? null,
    percent: steps ? Math.floor((doneSteps / steps) * 100) : 0,
  };
}

/** Assignment progress across its modules, weighted by steps. */
export function combinedPercent(modules: readonly ModuleProgress[]): number {
  let steps = 0;
  let done = 0;
  for (const m of modules) {
    steps += m.lessons.length + (m.isPolicy ? 1 : 0);
    done += m.completedLessons + (m.isPolicy && m.acknowledged ? 1 : 0);
  }
  return steps ? Math.floor((done / steps) * 100) : 0;
}

/** Seconds still required before a lesson can be completed. */
export function secondsRemaining(minSeconds: number, spent: number): number {
  return Math.max(0, minSeconds - spent);
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m ? `${m}:${String(r).padStart(2, "0")}` : `${r}s`;
}
