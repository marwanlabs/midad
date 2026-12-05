import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";
import { findOwnedAudiobook } from "@/lib/audiobook-access";

const MAX_BEAT_MS = 120_000;

// Accepts application/json or text/plain (navigator.sendBeacon).
export async function POST(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const body = JSON.parse(await request.text()) as {
      sessionId?: string;
      audiobookId?: string;
      deviceId?: string;
      deltaMs?: number;
    };
    if (!body.audiobookId) {
      return NextResponse.json({ error: "audiobookId is required" }, { status: 400 });
    }
    if (!(await findOwnedAudiobook(body.audiobookId, userId))) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const delta = Math.max(0, Math.min(MAX_BEAT_MS, Math.round(Number(body.deltaMs ?? 0))));

    if (body.sessionId && /^[0-9a-f-]{36}$/i.test(body.sessionId)) {
      const existing = await prisma.listeningSession.findFirst({
        where: { id: body.sessionId, userId, audiobookId: body.audiobookId },
      });
      if (existing) {
        const s = await prisma.listeningSession.update({
          where: { id: existing.id },
          data: { listenedMs: { increment: delta }, lastBeatAt: new Date() },
        });
        return NextResponse.json({ sessionId: s.id, listenedMs: s.listenedMs });
      }
    }

    const s = await prisma.listeningSession.create({
      data: {
        userId,
        audiobookId: body.audiobookId,
        deviceId: body.deviceId?.slice(0, 64) || null,
        listenedMs: delta,
      },
    });
    return NextResponse.json({ sessionId: s.id, listenedMs: s.listenedMs });
  } catch (error) {
    console.error("POST /api/listening/sessions error:", error);
    return NextResponse.json({ error: "Failed to record session" }, { status: 500 });
  }
}
