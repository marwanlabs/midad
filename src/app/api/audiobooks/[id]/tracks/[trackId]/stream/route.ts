import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";
import { findOwnedAudiobook } from "@/lib/audiobook-access";
import { parseRange, streamFileRange } from "@/lib/http-range";

type Ctx = { params: Promise<{ id: string; trackId: string }> };

async function handle(request: NextRequest, { params }: Ctx, headOnly: boolean) {
  try {
    const { id, trackId } = await params;
    const userId = await getCurrentUserId();
    if (!(await findOwnedAudiobook(id, userId)))
      return NextResponse.json({ error: "Not found" }, { status: 404 });

    const track = await prisma.audiobookTrack.findFirst({
      where: { id: trackId, audiobookId: id },
    });
    if (!track) return NextResponse.json({ error: "Track not found" }, { status: 404 });

    const stat = await fs.stat(track.filePath);
    const size = stat.size;
    const range = parseRange(request.headers.get("range"), size);

    const base = {
      "Content-Type": track.mimeType,
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, no-store",
    };

    if (range === "invalid") {
      return new NextResponse(null, {
        status: 416,
        headers: { ...base, "Content-Range": `bytes */${size}` },
      });
    }

    if (range) {
      const length = range.end - range.start + 1;
      return new NextResponse(headOnly ? null : streamFileRange(track.filePath, range.start, range.end), {
        status: 206,
        headers: {
          ...base,
          "Content-Range": `bytes ${range.start}-${range.end}/${size}`,
          "Content-Length": String(length),
        },
      });
    }

    return new NextResponse(headOnly ? null : streamFileRange(track.filePath, 0, size - 1), {
      status: 200,
      headers: { ...base, "Content-Length": String(size) },
    });
  } catch (error) {
    console.error("GET audiobook stream error:", error);
    return NextResponse.json({ error: "Audio file not found" }, { status: 404 });
  }
}

export async function GET(request: NextRequest, ctx: Ctx) {
  return handle(request, ctx, false);
}

export async function HEAD(request: NextRequest, ctx: Ctx) {
  return handle(request, ctx, true);
}
