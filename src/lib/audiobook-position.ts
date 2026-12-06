export interface PositionTrack {
  index: number;
  durationSec: number;
  startOffsetSec: number;
}

export function positionToGlobal(
  tracks: PositionTrack[],
  trackIndex: number,
  positionSec: number
): number {
  const t = tracks.find((x) => x.index === trackIndex);
  return (t?.startOffsetSec ?? 0) + Math.max(0, positionSec);
}

export function globalToPosition(
  tracks: PositionTrack[],
  globalSec: number
): { trackIndex: number; positionSec: number } {
  if (tracks.length === 0) return { trackIndex: 0, positionSec: 0 };
  let found = tracks[0];
  for (const t of tracks) {
    if (t.startOffsetSec <= globalSec) found = t;
  }
  return {
    trackIndex: found.index,
    positionSec: Math.max(0, globalSec - found.startOffsetSec),
  };
}

export function formatDuration(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  return `${m}:${String(sec).padStart(2, "0")}`;
}

export function formatRemaining(remainingSec: number): string {
  const s = Math.max(0, Math.round(remainingSec));
  if (s === 0) return "0m";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${Math.max(1, m)}m`;
}

/** Natural sort so "Chapter 2" < "Chapter 10". */
export function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}
