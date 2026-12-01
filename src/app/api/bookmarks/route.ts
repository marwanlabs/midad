import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const bookId = request.nextUrl.searchParams.get("bookId");

    const bookmarks = await prisma.bookmark.findMany({
      where: bookId ? { bookId, book: { userId } } : { book: { userId } },
      include: {
        book: { select: { id: true, title: true, author: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      bookmarks: bookmarks.map((b) => ({
        id: b.id,
        bookId: b.bookId,
        book: b.book,
        cfi: b.cfi,
        chapterTitle: b.chapterTitle,
        progressPercentage: Number(b.progressPercentage ?? 0),
        createdAt: b.createdAt,
      })),
    });
  } catch (error) {
    console.error("GET /api/bookmarks error:", error);
    return NextResponse.json({ error: "Failed to load bookmarks" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const body = await request.json();
    const { bookId, cfi, chapterTitle, progressPercentage } = body as {
      bookId?: string;
      cfi?: string;
      chapterTitle?: string | null;
      progressPercentage?: number;
    };

    if (!bookId || !cfi) {
      return NextResponse.json(
        { error: "bookId and cfi are required" },
        { status: 400 }
      );
    }

    // Verify book belongs to current user
    const book = await prisma.book.findFirst({ where: { id: bookId, userId } });
    if (!book) {
      return NextResponse.json({ error: "Book not found" }, { status: 404 });
    }

    const bookmark = await prisma.bookmark.create({
      data: {
        bookId,
        cfi,
        chapterTitle: chapterTitle?.slice(0, 255) || null,
        progressPercentage: Math.max(0, Math.min(100, Number(progressPercentage ?? 0))),
      },
    });

    return NextResponse.json(
      {
        bookmark: {
          id: bookmark.id,
          bookId: bookmark.bookId,
          cfi: bookmark.cfi,
          chapterTitle: bookmark.chapterTitle,
          progressPercentage: Number(bookmark.progressPercentage ?? 0),
          createdAt: bookmark.createdAt,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/bookmarks error:", error);
    return NextResponse.json({ error: "Failed to save bookmark" }, { status: 500 });
  }
}
