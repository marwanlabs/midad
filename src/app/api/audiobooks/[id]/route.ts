import { NextRequest, NextResponse } from "next/server";
import path from "path";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";
import { findOwnedAudiobook, serializeProgress } from "@/lib/audiobook-access";
import { getAudiobookStorageDir } from "@/lib/storage";
import { removeAudiobookFiles } from "@/lib/audiobook-metadata";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const userId = await getCurrentUserId();
    const owned = await findOwnedAudiobook(id, userId);
    if (!owned) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const deviceId = request.nextUrl.searchParams.get("deviceId")?.trim() || null;
    const ab = await prisma.audiobook.findUnique({
      where: { id },
      include: {
        tracks: { orderBy: { index: "asc" } },
        chapters: { orderBy: { index: "asc" } },
        progress: true,
        linkedBook: { select: { id: true, title: true } },
        deviceProgresses: { orderBy: { updatedAt: "desc" }, include: { device: true } },
      },
    });
    if (!ab) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const thisDevice = deviceId ? ab.deviceProgresses.find((d) => d.deviceId === deviceId) : null;

    return NextResponse.json({
      audiobook: {
        id: ab.id,
        title: ab.title,
        author: ab.author,
        narrator: ab.narrator,
        hasCover: Boolean(ab.coverImagePath),
        totalDurationSec: ab.totalDurationSec,
        status: ab.status,
        linkedBook: ab.linkedBook,
        tracks: ab.tracks.map((t) => ({
          id: t.id,
          index: t.index,
          title: t.title,
          durationSec: t.durationSec,
          startOffsetSec: t.startOffsetSec,
        })),
        chapters: ab.chapters.map((c) => ({
          index: c.index,
          title: c.title,
          trackIndex: c.trackIndex,
          startSec: c.startSec,
        })),
        progress: serializeProgress(ab.progress),
        thisDeviceProgress: serializeProgress(thisDevice ?? null),
        otherDevices: ab.deviceProgresses
          .filter((d) => d.deviceId !== deviceId)
          .map((d) => ({
            deviceName: d.device.name,
            ...serializeProgress(d),
          })),
      },
    });
  } catch (error) {
    console.error("GET /api/audiobooks/[id] error:", error);
    return NextResponse.json({ error: "Failed to load audiobook" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const userId = await getCurrentUserId();
    if (!(await findOwnedAudiobook(id, userId)))
      return NextResponse.json({ error: "Not found" }, { status: 404 });

    const body = (await request.json()) as {
      title?: string;
      author?: string | null;
      narrator?: string | null;
      linkedBookId?: string | null;
    };
    const data: Record<string, unknown> = {};
    if (typeof body.title === "string" && body.title.trim()) data.title = body.title.trim().slice(0, 255);
    if (body.author !== undefined) data.author = body.author?.trim().slice(0, 255) || null;
    if (body.narrator !== undefined) data.narrator = body.narrator?.trim().slice(0, 255) || null;
    if (body.linkedBookId !== undefined) {
      if (body.linkedBookId === null) data.linkedBookId = null;
      else {
        const b = await prisma.book.findFirst({
          where: { id: body.linkedBookId, userId },
          select: { id: true },
        });
        data.linkedBookId = b?.id ?? null;
      }
    }
    await prisma.audiobook.update({ where: { id }, data });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("PATCH /api/audiobooks/[id] error:", error);
    return NextResponse.json({ error: "Failed to update audiobook" }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const userId = await getCurrentUserId();
    if (!(await findOwnedAudiobook(id, userId)))
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    await prisma.audiobook.delete({ where: { id } });
    await removeAudiobookFiles(path.join(getAudiobookStorageDir(), id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/audiobooks/[id] error:", error);
    return NextResponse.json({ error: "Failed to delete audiobook" }, { status: 500 });
  }
}
