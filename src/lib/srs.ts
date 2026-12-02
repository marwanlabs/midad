export type SrsRating = 1 | 2 | 3 | 4;

export interface SrsState {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
}

export interface SrsResult extends SrsState {
  dueAt: Date;
  lastReviewedAt: Date;
}

const MIN_EASE = 1.3;
const TEN_MINUTES_MS = 10 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Anki-style SM-2 spaced repetition algorithm.
 * Ratings:
 *  1 = Again (forgot / mistake -> resets repetitions, increments lapses, re-queues in 10m)
 *  2 = Hard  (struggled -> smaller interval bump, slight ease penalty)
 *  3 = Good  (recalled -> standard SM-2 progression: 1d -> 6d -> interval * EF)
 *  4 = Easy  (effortless -> larger interval bump, slight ease bonus)
 */
export function computeNextSrs(
  state: Partial<SrsState>,
  rating: SrsRating,
  now: Date = new Date()
): SrsResult {
  const easeFactor = typeof state.easeFactor === "number" && state.easeFactor >= MIN_EASE
    ? state.easeFactor
    : 2.5;
  const intervalDays = typeof state.intervalDays === "number" && state.intervalDays >= 0
    ? state.intervalDays
    : 0;
  const repetitions = typeof state.repetitions === "number" && state.repetitions >= 0
    ? state.repetitions
    : 0;
  const lapses = typeof state.lapses === "number" && state.lapses >= 0
    ? state.lapses
    : 0;

  let nextEase = easeFactor;
  let nextInterval = intervalDays;
  let nextReps = repetitions;
  let nextLapses = lapses;
  let dueAt: Date;

  if (rating === 1) {
    // Again: reset streak, record lapse, penalize ease, review again soon
    nextReps = 0;
    nextLapses = lapses + 1;
    nextEase = Math.max(MIN_EASE, Number((easeFactor - 0.2).toFixed(2)));
    nextInterval = 0;
    dueAt = new Date(now.getTime() + TEN_MINUTES_MS);
  } else if (rating === 2) {
    // Hard
    nextEase = Math.max(MIN_EASE, Number((easeFactor - 0.15).toFixed(2)));
    if (repetitions === 0) {
      nextInterval = 0.5; // 12 hours
      nextReps = 1;
    } else {
      nextInterval = Math.max(1, Math.round(intervalDays * 1.2 * 10) / 10);
      nextReps = repetitions + 1;
    }
    dueAt = new Date(now.getTime() + Math.round(nextInterval * DAY_MS));
  } else if (rating === 3) {
    // Good
    nextReps = repetitions + 1;
    if (nextReps === 1) {
      nextInterval = 1;
    } else if (nextReps === 2) {
      nextInterval = 6;
    } else {
      nextInterval = Math.max(1, Math.round(intervalDays * easeFactor));
    }
    dueAt = new Date(now.getTime() + Math.round(nextInterval * DAY_MS));
  } else {
    // Easy
    nextReps = repetitions + 1;
    nextEase = Number((easeFactor + 0.15).toFixed(2));
    if (nextReps === 1) {
      nextInterval = 4;
    } else if (nextReps === 2) {
      nextInterval = 10;
    } else {
      nextInterval = Math.max(1, Math.round(intervalDays * easeFactor * 1.3));
    }
    dueAt = new Date(now.getTime() + Math.round(nextInterval * DAY_MS));
  }

  return {
    easeFactor: nextEase,
    intervalDays: nextInterval,
    repetitions: nextReps,
    lapses: nextLapses,
    dueAt,
    lastReviewedAt: now,
  };
}

export function formatInterval(intervalDays: number): string {
  if (intervalDays <= 0) return "< 10m";
  if (intervalDays < 1) {
    const hours = Math.max(1, Math.round(intervalDays * 24));
    return `${hours}h`;
  }
  if (intervalDays < 30) {
    return `${Math.round(intervalDays)}d`;
  }
  if (intervalDays < 365) {
    const months = Math.round((intervalDays / 30) * 10) / 10;
    return `${months}mo`;
  }
  const years = Math.round((intervalDays / 365) * 10) / 10;
  return `${years}y`;
}

export function previewIntervals(state: Partial<SrsState>): Record<SrsRating, string> {
  const now = new Date();
  return {
    1: formatInterval(computeNextSrs(state, 1, now).intervalDays),
    2: formatInterval(computeNextSrs(state, 2, now).intervalDays),
    3: formatInterval(computeNextSrs(state, 3, now).intervalDays),
    4: formatInterval(computeNextSrs(state, 4, now).intervalDays),
  };
}

export function formatDueBadge(dueAt: string | Date, repetitions: number): {
  label: string;
  isDue: boolean;
} {
  const due = typeof dueAt === "string" ? new Date(dueAt) : dueAt;
  const diffMs = due.getTime() - Date.now();
  if (repetitions === 0 && diffMs <= 0) {
    return { label: "New", isDue: true };
  }
  if (diffMs <= 0) {
    return { label: "Due now", isDue: true };
  }
  const diffDays = diffMs / DAY_MS;
  return { label: `In ${formatInterval(diffDays)}`, isDue: false };
}

export function formatDurationMs(ms: number): string {
  if (!ms || ms < 1000) return "0s";
  const totalSec = Math.floor(ms / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}
