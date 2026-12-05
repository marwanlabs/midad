import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import crypto from "crypto";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";
import { findOwnedAudiobook } from "@/lib/audiobook-access";
import { ensureDir, getAudiobookStorageDir } from "@/lib/storage";
import {
  AUDIO_EXTENSIONS,
  cleanTitleFromFilename,
  probeAudioFile,
} from "@/lib/audiobook-metadata";

type Ctx = { params: Promise<{ id: string }> };

// Streams the raw request body to disk (no formData / full buffering).
export async function PUT(request: NextRequest, { params }: Ctx) {
  let filePath: string | null = null;
  try {
    const { id } = await params;
    const userId = await getCurrentUserId();
    const audiobook = await findOwnedAudiobook(id, userId);
    if (!audiobook) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const filename = request.nextUrl.searchParams.get("filename")?.slice(0, 255) || "";
    const ext = path.extname(filename).toLowerCase();
    const mimeType = AUDIO_EXTENSIONS[ext];
    if (!mimeType) {
      return NextResponse.json(
        { error: `Unsupported audio type "${ext || "unknown"}"` },
        { status: 400 }
      );
    }
    if (!request.body) {
      return NextResponse.json({ error: "Empty body" }, { status: 400 });
    }

    const dir = path.join(getAudiobookStorageDir(), id);
    await ensureDir(dir);

    const last = await prisma.audiobookTrack.findFirst({
      where: { audiobookId: id },
      orderBy: { index: "desc" },
      select: { index: true },
    });
    const requested = Number(request.nextUrl.searchParams.get("index"));
    const index = Number.isInteger(requested) && requested >= 0 ? requested : (last?.index ?? -1) + 1;

    filePath = path.join(dir, `${index}-${crypto.randomUUID()}${ext}`);
    await pipeline(
      Readable.fromWeb(request.body as import("stream/web").ReadableStream),
      fs.createWriteStream(filePath)
    );
    const stat = await fsp.stat(filePath);
    if (stat.size === 0) throw new Error("Uploaded file is empty");

    const probe = await probeAudioFile(filePath);
    if (!probe.durationSec || !Number.isFinite(probe.durationSec)) {
      throw new Error("Could not read audio duration (corrupt or unsupported file)");
    }

    const trackTitle = probe.title?.trim() || cleanTitleFromFilename(filename);
    const track = await prisma.audiobookTrack.create({
      data: {
        audiobookId: id,
        index,
        title: trackTitle.slice(0, 255),
        originalName: filename,
        filePath,
        mimeType,
        sizeBytes: BigInt(stat.size),
        durationSec: probe.durationSec,
      },
    });

    // Fill cover / metadata from the first track that has them.
    const patch: Record<string, unknown> = {};
    if (!audiobook.coverImagePath && probe.cover) {
      const coverPath = path.join(dir, `cover${probe.cover.ext}`);
      await fsp.writeFile(coverPath, probe.cover.data);
      patch.coverImagePath = coverPath;
    }
    if (!audiobook.author && probe.artist) patch.author = probe.artist.slice(0, 255);
    if (!audiobook.narrator && probe.narrator) patch.narrator = probe.narrator.slice(0, 255);
    if (audiobook.title === "Untitled audiobook" && (probe.album || probe.title)) {
      patch.title = (probe.album || probe.title)!.slice(0, 255);
    }
    if (Object.keys(patch).length) {
      await prisma.audiobook.update({ where: { id }, data: patch });
    }

    return NextResponse.json({
      track: { id: track.id, index: track.index, title: track.title, durationSec: track.durationSec },
    });
  } catch (error) {
    if (filePath) await fsp.rm(filePath, { force: true }).catch(() => {});
    console.error("PUT /api/audiobooks/[id]/tracks error:", error);
    const message = error instanceof Error ? error.message : "Upload failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
