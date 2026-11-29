import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(request: NextRequest) {
  try {
    const bookId = request.nextUrl.searchParams.get("bookId");
    if (!bookId) {
      return NextResponse.json({ error: "bookId is required" }, { status: 400 });
    }

    const progress = await prisma.readingProgress.findUnique({
      where: { bookId },
    });

    return NextResponse.json({
      progress: progress
        ? {
            currentCfi: progress.currentCfi,
            progressPercentage: Number(progress.progressPercentage ?? 0),
            updatedAt: progress.updatedAt,
          }
        : null,
    });
  } catch (error) {
    console.error("GET /api/progress error:", error);
    return NextResponse.json({ error: "Failed to fetch progress" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { bookId, currentCfi, progressPercentage } = body as {
      bookId?: string;
      currentCfi?: string;
      progressPercentage?: number;
    };

    if (!bookId || !currentCfi) {
      return NextResponse.json(
        { error: "bookId and currentCfi are required" },
        { status: 400 }
      );
    }

    const clampedPct = Math.max(0, Math.min(100, Number(progressPercentage ?? 0)));

    const progress = await prisma.readingProgress.upsert({
      where: { bookId },
      update: {
        currentCfi,
        progressPercentage: clampedPct,
      },
      create: {
        bookId,
        currentCfi,
        progressPercentage: clampedPct,
      },
    });

    return NextResponse.json({
      progress: {
        currentCfi: progress.currentCfi,
        progressPercentage: Number(progress.progressPercentage ?? 0),
        updatedAt: progress.updatedAt,
      },
    });
  } catch (error) {
    console.error("POST /api/progress error:", error);
    return NextResponse.json({ error: "Failed to save progress" }, { status: 500 });
  }
}
