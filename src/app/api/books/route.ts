import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";

export async function GET() {
  try {
    const userId = await getCurrentUserId();
    const books = await prisma.book.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      include: {
        progress: true,
        _count: {
          select: { annotations: true, vocabulary: true },
        },
      },
    });

    return NextResponse.json({
      books: books.map((b) => ({
        id: b.id,
        title: b.title,
        author: b.author,
        language: b.language || "en",
        hasCover: Boolean(b.coverImagePath),
        createdAt: b.createdAt,
        updatedAt: b.updatedAt,
        progress: b.progress
          ? {
              currentCfi: b.progress.currentCfi,
              progressPercentage: Number(b.progress.progressPercentage ?? 0),
              updatedAt: b.progress.updatedAt,
            }
          : null,
        annotationsCount: b._count.annotations,
        vocabularyCount: b._count.vocabulary,
      })),
    });
  } catch (error) {
    console.error("GET /api/books error:", error);
    return NextResponse.json(
      { error: "Failed to load books. Ensure PostgreSQL is running." },
      { status: 500 }
    );
  }
}
