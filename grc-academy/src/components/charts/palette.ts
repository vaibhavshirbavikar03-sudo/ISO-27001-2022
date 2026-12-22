import type { TrainingStatus } from "@/lib/validation/assignments";

/**
 * Chart colours. Training statuses are states, so they use the status palette
 * (good / serious / critical) with series blue for "in progress" and a neutral
 * slate for "not started". Validated in stacking order (adjacent pairs pass the
 * colour-vision and normal-vision separation checks); orange is below 3:1
 * against white, so every chart also has a text legend, tooltips and a table.
 */
export const STATUS_COLORS: Record<TrainingStatus, string> = {
  completed: "#0aac23",
  in_progress: "#257de0",
  not_started: "#94a3b8",
  overdue: "#f18a59",
  failed: "#dc3c3d",
};

/** Stacking order: done → still to do → problems. */
export const STATUS_ORDER: TrainingStatus[] = ["completed", "in_progress", "not_started", "overdue", "failed"];

/** Single-hue magnitude bars. */
export const SERIES_BLUE = "#257de0";
export const GRID = "#e2e8f0";
export const AXIS_TEXT = "#64748b";
