import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";
import { findOwnedAudiobook, serializeProgress } from "@/lib/audiobook-access";

export async function GET(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const audiobookId = request.nextUrl.searchParams.get("audiobookId");
    if (!audiobookId) return NextResponse.json({ error: "audiobookId is required" }, { status: 400 });
    if (!(await findOwnedAudiobook(audiobookId, userId)))
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    const progress = await prisma.listeningProgress.findUnique({ where: { audiobookId } });
    return NextResponse.json({ progress: serializeProgress(progress) });
  } catch (error) {
    console.error("GET /api/audiobooks/progress error:", error);
    return NextResponse.json({ error: "Failed to fetch progress" }, { status: 500 });
  }
}

// Accepts application/json or text/plain (navigator.sendBeacon).
export async function POST(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const body = JSON.parse(await request.text()) as {
      audiobookId?: string;
      trackIndex?: number;
      positionSec?: number;
      playbackRate?: number;
      finished?: boolean;
      deviceId?: string;
      deviceName?: string;
      platform?: string;
    };

    if (!body.audiobookId) {
      return NextResponse.json({ error: "audiobookId is required" }, { status: 400 });
    }
    const ab = await findOwnedAudiobook(body.audiobookId, userId);
    if (!ab) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const track = await prisma.audiobookTrack.findFirst({
      where: { audiobookId: ab.id, index: Math.max(0, Math.floor(Number(body.trackIndex ?? 0))) },
    });
    if (!track) return NextResponse.json({ error: "Track not found" }, { status: 400 });

    const positionSec = Math.max(0, Math.min(Number(body.positionSec ?? 0), track.durationSec));
    const globalPositionSec = track.startOffsetSec + positionSec;
    const finished =
      Boolean(body.finished) ||
      (ab.totalDurationSec > 0 && globalPositionSec >= ab.totalDurationSec - 2);
    const pct = finished
      ? 100
      : ab.totalDurationSec > 0
        ? Math.max(0, Math.min(100, (globalPositionSec / ab.totalDurationSec) * 100))
        : 0;
    const rate = Math.max(0.25, Math.min(4, Number(body.playbackRate ?? 1)));

    const data = {
      trackIndex: track.index,
      positionSec,
      globalPositionSec,
      progressPercentage: Math.round(pct * 100) / 100,
    };

    const progress = await prisma.listeningProgress.upsert({
      where: { audiobookId: ab.id },
      update: { ...data, playbackRate: rate, finished },
      create: { audiobookId: ab.id, ...data, playbackRate: rate, finished },
    });

    const deviceId = body.deviceId?.trim().slice(0, 64);
    if (deviceId) {
      const name = body.deviceName?.trim().slice(0, 100) || "My Device";
      const platform = body.platform?.trim().slice(0, 50) || "desktop";
      await prisma.device.upsert({
        where: { id: deviceId },
        update: { name, platform, userId, lastSeenAt: new Date() },
        create: { id: deviceId, userId, name, platform, lastSeenAt: new Date() },
      });
      await prisma.deviceListeningProgress.upsert({
        where: { audiobookId_deviceId: { audiobookId: ab.id, deviceId } },
        update: data,
        create: { audiobookId: ab.id, deviceId, ...data },
      });
    }

    await prisma.audiobook.update({ where: { id: ab.id }, data: { updatedAt: new Date() } });
    return NextResponse.json({ progress: serializeProgress(progress) });
  } catch (error) {
    console.error("POST /api/audiobooks/progress error:", error);
    return NextResponse.json({ error: "Failed to save progress" }, { status: 500 });
  }
}
