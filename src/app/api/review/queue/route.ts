import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const type = request.nextUrl.searchParams.get("type") || "highlight";
    const bookId = request.nextUrl.searchParams.get("bookId");
    const color = request.nextUrl.searchParams.get("color");
    const includeAll = request.nextUrl.searchParams.get("includeAll") === "true";
    const newLimit = Math.min(
      50,
      Math.max(1, Number(request.nextUrl.searchParams.get("newLimit") || "10"))
    );
    const now = new Date();

    if (type === "vocab") {
      const where: Record<string, unknown> = { userId };
      if (bookId && bookId !== "all") where.bookId = bookId;

      const allItems = await prisma.vocabularyBuilder.findMany({
        where,
        include: { book: { select: { id: true, title: true } } },
        orderBy: [{ dueAt: "asc" }, { createdAt: "desc" }],
      });

      const dueItems = allItems.filter((i) => i.dueAt <= now);
      const newItems = dueItems.filter((i) => i.repetitions === 0);
      const reviewItems = dueItems.filter((i) => i.repetitions > 0);
      const queue = includeAll ? allItems : [...reviewItems, ...newItems];

      return NextResponse.json({
        items: queue,
        dueCount: dueItems.length,
        newCount: newItems.length,
        totalCount: allItems.length,
      });
    }

    // Readwise-style highlight queue
    const where: Record<string, unknown> = {
      OR: [{ book: { userId } }, { audiobook: { userId } }],
      archivedFromReview: false,
    };
    if (bookId && bookId !== "all") where.bookId = bookId;
    if (color && color !== "all") where.colorCode = color;

    const allHighlights = await prisma.annotation.findMany({
      where,
      include: {
        book: { select: { id: true, title: true, author: true } },
        audiobook: { select: { id: true, title: true, author: true } },
      },
      orderBy: [{ dueAt: "asc" }, { createdAt: "desc" }],
    });

    const dueHighlights = allHighlights.filter((h) => h.dueAt <= now);
    const reviewHighlights = dueHighlights.filter((h) => h.repetitions > 0);
    const newHighlights = dueHighlights.filter((h) => h.repetitions === 0);

    const queue = includeAll
      ? allHighlights
      : [...reviewHighlights, ...newHighlights.slice(0, newLimit)];

    return NextResponse.json({
      items: queue,
      dueCount: reviewHighlights.length + Math.min(newHighlights.length, newLimit),
      totalDueCount: dueHighlights.length,
      newCount: newHighlights.length,
      totalCount: allHighlights.length,
    });
  } catch (error) {
    console.error("GET /api/review/queue error:", error);
    return NextResponse.json(
      { error: "Failed to load review queue" },
      { status: 500 }
    );
  }
}
