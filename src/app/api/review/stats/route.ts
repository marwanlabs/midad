import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";

function toDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export async function GET(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const days = Math.min(60, Math.max(7, Number(request.nextUrl.searchParams.get("days") || "14")));

    const now = new Date();
    const todayKey = toDateKey(now);
    const startOfRange = new Date(now);
    startOfRange.setUTCHours(0, 0, 0, 0);
    startOfRange.setUTCDate(startOfRange.getUTCDate() - (days - 1));

    const [logs, lapsedVocab, lapsedHighlights, listeningSessions] = await Promise.all([
      prisma.reviewLog.findMany({
        where: { userId },
        orderBy: { reviewedAt: "desc" },
        take: 5000,
      }),
      prisma.vocabularyBuilder.findMany({
        where: { userId, lapses: { gt: 0 } },
        include: { book: { select: { id: true, title: true } } },
        orderBy: [{ lapses: "desc" }, { lastReviewedAt: "desc" }],
        take: 6,
      }),
      prisma.annotation.findMany({
        where: {
          OR: [{ book: { userId } }, { audiobook: { userId } }],
          archivedFromReview: false,
          lapses: { gt: 0 },
        },
        include: {
          book: { select: { id: true, title: true, author: true } },
          audiobook: { select: { id: true, title: true, author: true } },
        },
        orderBy: [{ lapses: "desc" }, { lastReviewedAt: "desc" }],
        take: 6,
      }),
      prisma.listeningSession.findMany({
        where: { userId },
        select: { startedAt: true, lastBeatAt: true, listenedMs: true },
        orderBy: { startedAt: "desc" },
        take: 5000,
      }),
    ]);

    // Build daily buckets
    const dailyMap = new Map<
      string,
      {
        date: string;
        vocabMs: number;
        highlightMs: number;
        vocabCount: number;
        highlightCount: number;
        listeningMs: number;
      }
    >();

    for (let i = 0; i < days; i++) {
      const d = new Date(startOfRange);
      d.setUTCDate(startOfRange.getUTCDate() + i);
      const key = toDateKey(d);
      dailyMap.set(key, {
        date: key,
        vocabMs: 0,
        highlightMs: 0,
        vocabCount: 0,
        highlightCount: 0,
        listeningMs: 0,
      });
    }

    let todayMs = 0;
    let todayCount = 0;
    let weekMs = 0;
    let totalMs = 0;
    let totalCount = logs.length;
    let passedCount = 0;

    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 6);
    sevenDaysAgo.setUTCHours(0, 0, 0, 0);

    const activeDays = new Set<string>();

    for (const log of logs) {
      const key = toDateKey(log.reviewedAt);
      activeDays.add(key);
      totalMs += log.durationMs;
      if (log.rating >= 3) passedCount += 1;

      if (key === todayKey) {
        todayMs += log.durationMs;
        todayCount += 1;
      }
      if (log.reviewedAt >= sevenDaysAgo) {
        weekMs += log.durationMs;
      }

      const bucket = dailyMap.get(key);
      if (bucket) {
        if (log.itemType === "vocab") {
          bucket.vocabMs += log.durationMs;
          bucket.vocabCount += 1;
        } else {
          bucket.highlightMs += log.durationMs;
          bucket.highlightCount += 1;
        }
      }
    }

    let todayListeningMs = 0;
    let weekListeningMs = 0;
    let totalListeningMs = 0;
    for (const s of listeningSessions) {
      const key = toDateKey(s.lastBeatAt);
      activeDays.add(key);
      totalListeningMs += s.listenedMs;
      if (key === todayKey) todayListeningMs += s.listenedMs;
      if (s.lastBeatAt >= sevenDaysAgo) weekListeningMs += s.listenedMs;
      const bucket = dailyMap.get(key);
      if (bucket) bucket.listeningMs += s.listenedMs;
    }

    // Calculate current streak (consecutive days up to today or yesterday)
    let streakDays = 0;
    const cursor = new Date(now);
    cursor.setUTCHours(0, 0, 0, 0);
    if (!activeDays.has(toDateKey(cursor))) {
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }
    while (activeDays.has(toDateKey(cursor))) {
      streakDays += 1;
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }

    const retentionRate =
      totalCount > 0 ? Math.round((passedCount / totalCount) * 100) : 0;

    return NextResponse.json({
      todayMs,
      todayCount,
      weekMs,
      totalMs,
      todayListeningMs,
      weekListeningMs,
      totalListeningMs,
      totalCount,
      streakDays,
      retentionRate,
      dailySeries: Array.from(dailyMap.values()),
      mostMissed: {
        vocab: lapsedVocab,
        highlights: lapsedHighlights,
      },
    });
  } catch (error) {
    console.error("GET /api/review/stats error:", error);
    return NextResponse.json(
      { error: "Failed to load review stats" },
      { status: 500 }
    );
  }
}
