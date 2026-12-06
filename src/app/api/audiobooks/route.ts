import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";
import { serializeProgress } from "@/lib/audiobook-access";

export async function GET(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const currentDeviceId = request.nextUrl.searchParams.get("deviceId")?.trim() || null;

    const [books, devices] = await Promise.all([
      prisma.audiobook.findMany({
        where: { userId, status: "ready" },
        orderBy: { updatedAt: "desc" },
        include: {
          progress: true,
          linkedBook: { select: { id: true, title: true } },
          _count: { select: { tracks: true, chapters: true } },
        },
      }),
      prisma.device.findMany({
        where: { userId },
        orderBy: { lastSeenAt: "desc" },
        include: {
          listeningProgresses: {
            orderBy: { updatedAt: "desc" },
            take: 1,
            include: {
              audiobook: {
                select: {
                  id: true,
                  title: true,
                  author: true,
                  coverImagePath: true,
                  totalDurationSec: true,
                  progress: { select: { finished: true } },
                },
              },
            },
          },
        },
      }),
    ]);

    const entries = devices.flatMap((dev) => {
      const latest = dev.listeningProgresses[0];
      if (!latest?.audiobook) return [];
      const pct = Number(latest.progressPercentage ?? 0);
      if (latest.audiobook.progress?.finished || pct >= 99.5) return [];
      return [
        {
          deviceId: dev.id,
          deviceName: dev.name,
          platform: dev.platform || "desktop",
          audiobookId: latest.audiobook.id,
          title: latest.audiobook.title,
          author: latest.audiobook.author,
          hasCover: Boolean(latest.audiobook.coverImagePath),
          totalDurationSec: latest.audiobook.totalDurationSec,
          trackIndex: latest.trackIndex,
          positionSec: latest.positionSec,
          globalPositionSec: latest.globalPositionSec,
          progressPercentage: Number(latest.progressPercentage ?? 0),
          updatedAt: latest.updatedAt.toISOString(),
        },
      ];
    });

    const thisDevice = currentDeviceId
      ? entries.find((e) => e.deviceId === currentDeviceId) || null
      : null;
    const thisTime = thisDevice ? new Date(thisDevice.updatedAt).getTime() : 0;

    const otherDevices = entries
      .filter((e) => {
        if (currentDeviceId && e.deviceId === currentDeviceId) return false;
        if (thisDevice) {
          if (new Date(e.updatedAt).getTime() <= thisTime) return false;
          if (
            e.audiobookId === thisDevice.audiobookId &&
            Math.abs(e.globalPositionSec - thisDevice.globalPositionSec) < 5
          )
            return false;
        }
        return true;
      })
      .sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt));

    return NextResponse.json({
      audiobooks: books.map((b) => ({
        id: b.id,
        title: b.title,
        author: b.author,
        narrator: b.narrator,
        hasCover: Boolean(b.coverImagePath),
        totalDurationSec: b.totalDurationSec,
        trackCount: b._count.tracks,
        linkedBook: b.linkedBook,
        createdAt: b.createdAt,
        updatedAt: b.updatedAt,
        progress: serializeProgress(b.progress),
      })),
      continueListening: { thisDevice, otherDevices },
    });
  } catch (error) {
    console.error("GET /api/audiobooks error:", error);
    return NextResponse.json({ error: "Failed to load audiobooks" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const body = (await request.json().catch(() => ({}))) as {
      title?: string;
      author?: string;
      linkedBookId?: string | null;
    };

    let linkedBookId: string | null = null;
    if (body.linkedBookId) {
      const book = await prisma.book.findFirst({
        where: { id: body.linkedBookId, userId },
        select: { id: true },
      });
      linkedBookId = book?.id ?? null;
    }

    const audiobook = await prisma.audiobook.create({
      data: {
        userId,
        title: body.title?.trim().slice(0, 255) || "Untitled audiobook",
        author: body.author?.trim().slice(0, 255) || null,
        linkedBookId,
        status: "uploading",
      },
    });
    return NextResponse.json({ audiobook: { id: audiobook.id } }, { status: 201 });
  } catch (error) {
    console.error("POST /api/audiobooks error:", error);
    return NextResponse.json({ error: "Failed to create audiobook" }, { status: 500 });
  }
}
