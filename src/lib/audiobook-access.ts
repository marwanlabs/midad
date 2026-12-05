import { prisma } from "@/lib/db";

export async function findOwnedAudiobook(id: string, userId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return prisma.audiobook.findFirst({ where: { id, userId } });
}

export function serializeProgress(
  p: {
    trackIndex: number;
    positionSec: number;
    globalPositionSec: number;
    progressPercentage: unknown;
    updatedAt: Date;
    playbackRate?: number;
    finished?: boolean;
  } | null
) {
  if (!p) return null;
  return {
    trackIndex: p.trackIndex,
    positionSec: p.positionSec,
    globalPositionSec: p.globalPositionSec,
    progressPercentage: Number(p.progressPercentage ?? 0),
    playbackRate: p.playbackRate ?? 1,
    finished: p.finished ?? false,
    updatedAt: p.updatedAt.toISOString(),
  };
}
