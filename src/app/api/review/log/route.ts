import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";
import { computeNextSrs, type SrsRating } from "@/lib/srs";

const MAX_CARD_DURATION_MS = 300_000; // 5 minutes cap per single card

export async function POST(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const body = (await request.json()) as {
      itemType?: "vocab" | "highlight";
      itemId?: string;
      rating?: number;
      durationMs?: number;
    };

    const { itemType, itemId, rating, durationMs } = body;
    if (
      (itemType !== "vocab" && itemType !== "highlight") ||
      !itemId ||
      ![1, 2, 3, 4].includes(Number(rating))
    ) {
      return NextResponse.json(
        { error: "Valid itemType, itemId, and rating (1-4) are required" },
        { status: 400 }
      );
    }

    const safeRating = Number(rating) as SrsRating;
    const safeDuration = Math.min(
      MAX_CARD_DURATION_MS,
      Math.max(0, Math.round(Number(durationMs) || 0))
    );
    const now = new Date();

    if (itemType === "vocab") {
      const existing = await prisma.vocabularyBuilder.findFirst({
        where: { id: itemId, userId },
      });
      if (!existing) {
        return NextResponse.json({ error: "Vocabulary item not found" }, { status: 404 });
      }

      const next = computeNextSrs(existing, safeRating, now);
      const nextMastered =
        safeRating === 1 ? false : next.intervalDays >= 21 ? true : existing.mastered;

      const [updated, log] = await prisma.$transaction([
        prisma.vocabularyBuilder.update({
          where: { id: itemId },
          data: {
            easeFactor: next.easeFactor,
            intervalDays: next.intervalDays,
            repetitions: next.repetitions,
            lapses: next.lapses,
            dueAt: next.dueAt,
            lastReviewedAt: next.lastReviewedAt,
            mastered: nextMastered,
          },
        }),
        prisma.reviewLog.create({
          data: {
            userId,
            itemType: "vocab",
            itemId,
            rating: safeRating,
            durationMs: safeDuration,
            intervalDays: next.intervalDays,
            easeFactor: next.easeFactor,
            reviewedAt: now,
          },
        }),
      ]);

      return NextResponse.json({ item: updated, log });
    }

    // Highlight review
    const existing = await prisma.annotation.findFirst({
      where: { id: itemId, book: { userId } },
    });
    if (!existing) {
      return NextResponse.json({ error: "Highlight not found" }, { status: 404 });
    }

    const next = computeNextSrs(existing, safeRating, now);
    const [updated, log] = await prisma.$transaction([
      prisma.annotation.update({
        where: { id: itemId },
        data: {
          easeFactor: next.easeFactor,
          intervalDays: next.intervalDays,
          repetitions: next.repetitions,
          lapses: next.lapses,
          dueAt: next.dueAt,
          lastReviewedAt: next.lastReviewedAt,
        },
      }),
      prisma.reviewLog.create({
        data: {
          userId,
          itemType: "highlight",
          itemId,
          rating: safeRating,
          durationMs: safeDuration,
          intervalDays: next.intervalDays,
          easeFactor: next.easeFactor,
          reviewedAt: now,
        },
      }),
    ]);

    return NextResponse.json({ item: updated, log });
  } catch (error) {
    console.error("POST /api/review/log error:", error);
    return NextResponse.json({ error: "Failed to log review" }, { status: 500 });
  }
}
