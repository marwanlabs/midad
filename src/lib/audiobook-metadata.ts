import fs from "fs/promises";
import path from "path";
import { prisma } from "@/lib/db";

export const AUDIO_EXTENSIONS: Record<string, string> = {
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".m4b": "audio/mp4",
  ".aac": "audio/aac",
  ".ogg": "audio/ogg",
  ".opus": "audio/ogg",
  ".oga": "audio/ogg",
  ".wav": "audio/wav",
  ".flac": "audio/flac",
};

export interface ProbeResult {
  durationSec: number;
  title: string | null;
  artist: string | null;
  album: string | null;
  narrator: string | null;
  cover: { data: Uint8Array; ext: string } | null;
  chapters: { title: string; startSec: number }[];
}

export async function probeAudioFile(filePath: string): Promise<ProbeResult> {
  const { parseFile, selectCover } = await import("music-metadata");
  const meta = await parseFile(filePath, { duration: true, includeChapters: true });
  const cover = selectCover(meta.common.picture);
  const ext = cover?.format?.includes("png") ? ".png" : ".jpg";
  const chapters = (meta.common.chapters ?? meta.format.chapters ?? [])
    .map((c) => ({
      title: (c.title || "").trim(),
      startSec: c.start / ((c as { timeScale?: number }).timeScale ?? 1),
    }))
    .filter((c) => Number.isFinite(c.startSec))
    .sort((a, b) => a.startSec - b.startSec);

  return {
    durationSec: meta.format.duration ?? 0,
    title: meta.common.title ?? meta.common.album ?? null,
    artist: meta.common.artist ?? meta.common.albumArtist ?? null,
    album: meta.common.album ?? null,
    narrator: meta.common.composers?.[0] ?? null,
    cover: cover ? { data: cover.data, ext } : null,
    chapters,
  };
}

/** Recompute track offsets, total duration and chapter rows. */
export async function rebuildAudiobookLayout(audiobookId: string): Promise<void> {
  const tracks = await prisma.audiobookTrack.findMany({
    where: { audiobookId },
    orderBy: { index: "asc" },
  });

  let offset = 0;
  for (const t of tracks) {
    if (t.startOffsetSec !== offset) {
      await prisma.audiobookTrack.update({
        where: { id: t.id },
        data: { startOffsetSec: offset },
      });
    }
    offset += t.durationSec;
  }

  const chapterRows: {
    audiobookId: string;
    index: number;
    title: string;
    trackIndex: number;
    startSec: number;
  }[] = [];

  // Embedded chapters (m4b / ID3 CHAP) are only read for single-file books.
  let embedded: ProbeResult["chapters"] = [];
  if (tracks.length === 1) {
    try {
      embedded = (await probeAudioFile(tracks[0].filePath)).chapters;
    } catch {
      embedded = [];
    }
  }

  if (embedded.length > 1) {
    embedded.forEach((c, i) =>
      chapterRows.push({
        audiobookId,
        index: i,
        title: c.title || `Chapter ${i + 1}`,
        trackIndex: tracks[0].index,
        startSec: c.startSec,
      })
    );
  } else {
    tracks.forEach((t, i) =>
      chapterRows.push({
        audiobookId,
        index: i,
        title: t.title || `Chapter ${i + 1}`,
        trackIndex: t.index,
        startSec: 0,
      })
    );
  }

  await prisma.$transaction([
    prisma.audiobookChapter.deleteMany({ where: { audiobookId } }),
    prisma.audiobookChapter.createMany({ data: chapterRows }),
    prisma.audiobook.update({
      where: { id: audiobookId },
      data: { totalDurationSec: offset },
    }),
  ]);
}

export function cleanTitleFromFilename(name: string): string {
  return path
    .basename(name, path.extname(name))
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function removeAudiobookFiles(dir: string): Promise<void> {
  await fs.rm(dir, { recursive: true, force: true });
}
