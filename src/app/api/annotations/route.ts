import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";
import { formatDuration } from "@/lib/audiobook-position";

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

    const annotations = await prisma.annotation.findMany({
      where,
      include: {
        book: { select: { id: true, title: true, author: true } },
        audiobook: { select: { id: true, title: true, author: true } },
      },
      orderBy: audiobookId ? { timestampSec: "asc" } : { createdAt: "desc" },
    });

    return NextResponse.json({ annotations });
  } catch (error) {
    console.error("GET /api/annotations error:", error);
    return NextResponse.json({ error: "Failed to load annotations" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const body = await request.json();
    const {
      bookId,
      audiobookId,
      cfiRange,
      timestampSec,
      chapterTitle,
      highlightedText,
      noteContent,
      handwrittenData,
      noteMode,
      colorCode,
    } = body as {
      bookId?: string;
      audiobookId?: string;
      cfiRange?: string;
      timestampSec?: number;
      chapterTitle?: string | null;
      highlightedText?: string;
      noteContent?: string | null;
      handwrittenData?: string | null;
      noteMode?: string | null;
      colorCode?: string;
    };

    if (audiobookId) {
      if (typeof timestampSec !== "number" || !Number.isFinite(timestampSec) || timestampSec < 0) {
        return NextResponse.json(
          { error: "timestampSec is required for audiobook notes" },
          { status: 400 }
        );
      }

      const audiobook = await prisma.audiobook.findFirst({
        where: { id: audiobookId, userId },
      });
      if (!audiobook) {
        return NextResponse.json({ error: "Audiobook not found" }, { status: 404 });
      }

      const cleanChapter = chapterTitle?.trim().slice(0, 255) || null;
      const timeLabel = formatDuration(timestampSec);
      const label =
        highlightedText?.trim() ||
        (cleanChapter ? `${cleanChapter} · ${timeLabel}` : timeLabel);

      const annotation = await prisma.annotation.create({
        data: {
          audiobookId,
          timestampSec,
          chapterTitle: cleanChapter,
          highlightedText: label,
          noteContent: noteContent?.trim() || null,
          handwrittenData:
            typeof handwrittenData === "string" && handwrittenData.trim()
              ? handwrittenData
              : null,
          noteMode: noteMode === "handwritten" ? "handwritten" : "text",
          colorCode: colorCode || "yellow",
        },
        include: {
          audiobook: { select: { id: true, title: true, author: true } },
        },
      });

      return NextResponse.json({ annotation }, { status: 201 });
    }

    if (!bookId || !cfiRange || !highlightedText) {
      return NextResponse.json(
        { error: "bookId, cfiRange, and highlightedText are required" },
        { status: 400 }
      );
    }

    const annotation = await prisma.annotation.create({
      data: {
        bookId,
        cfiRange,
        highlightedText: highlightedText.trim(),
        noteContent: noteContent?.trim() || null,
        handwrittenData:
          typeof handwrittenData === "string" && handwrittenData.trim()
            ? handwrittenData
            : null,
        noteMode: noteMode === "handwritten" ? "handwritten" : "text",
        colorCode: colorCode || "yellow",
      },
    });

    return NextResponse.json({ annotation }, { status: 201 });
  } catch (error) {
    console.error("POST /api/annotations error:", error);
    return NextResponse.json({ error: "Failed to create annotation" }, { status: 500 });
  }
}
