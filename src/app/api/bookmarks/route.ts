import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const bookId = request.nextUrl.searchParams.get("bookId");
    const audiobookId = request.nextUrl.searchParams.get("audiobookId");

    const where = bookId
      ? { bookId, book: { userId } }
      : audiobookId
        ? { audiobookId, audiobook: { userId } }
        : {
            OR: [{ book: { userId } }, { audiobook: { userId } }],
          };

    const bookmarks = await prisma.bookmark.findMany({
      where,
      include: {
        book: { select: { id: true, title: true, author: true } },
        audiobook: { select: { id: true, title: true, author: true } },
      },
      orderBy: audiobookId ? { timestampSec: "asc" } : { createdAt: "desc" },
    });

    return NextResponse.json({
      bookmarks: bookmarks.map((b) => ({
        id: b.id,
        bookId: b.bookId,
        book: b.book,
        audiobookId: b.audiobookId,
        audiobook: b.audiobook,
        cfi: b.cfi,
        timestampSec: b.timestampSec,
        label: b.label,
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
    const { bookId, audiobookId, cfi, timestampSec, label, chapterTitle, progressPercentage } = body as {
      bookId?: string;
      audiobookId?: string;
      cfi?: string;
      timestampSec?: number;
      label?: string | null;
      chapterTitle?: string | null;
      progressPercentage?: number;
    };

    const cleanLabel = typeof label === "string" ? label.trim().slice(0, 255) || null : null;

    if (audiobookId) {
      if (typeof timestampSec !== "number" || !Number.isFinite(timestampSec) || timestampSec < 0) {
        return NextResponse.json(
          { error: "timestampSec is required for audiobook bookmarks" },
          { status: 400 }
        );
      }

      const audiobook = await prisma.audiobook.findFirst({
        where: { id: audiobookId, userId },
      });
      if (!audiobook) {
        return NextResponse.json({ error: "Audiobook not found" }, { status: 404 });
      }

      const bookmark = await prisma.bookmark.create({
        data: {
          audiobookId,
          timestampSec,
          label: cleanLabel,
          chapterTitle: chapterTitle?.slice(0, 255) || null,
          progressPercentage: Math.max(0, Math.min(100, Number(progressPercentage ?? 0))),
        },
        include: {
          audiobook: { select: { id: true, title: true, author: true } },
        },
      });

      return NextResponse.json(
        {
          bookmark: {
            id: bookmark.id,
            bookId: bookmark.bookId,
            audiobookId: bookmark.audiobookId,
            audiobook: bookmark.audiobook,
            cfi: bookmark.cfi,
            timestampSec: bookmark.timestampSec,
            label: bookmark.label,
            chapterTitle: bookmark.chapterTitle,
            progressPercentage: Number(bookmark.progressPercentage ?? 0),
            createdAt: bookmark.createdAt,
          },
        },
        { status: 201 }
      );
    }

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
        label: cleanLabel,
        chapterTitle: chapterTitle?.slice(0, 255) || null,
        progressPercentage: Math.max(0, Math.min(100, Number(progressPercentage ?? 0))),
      },
    });

    return NextResponse.json(
      {
        bookmark: {
          id: bookmark.id,
          bookId: bookmark.bookId,
          audiobookId: bookmark.audiobookId,
          cfi: bookmark.cfi,
          timestampSec: bookmark.timestampSec,
          label: bookmark.label,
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
