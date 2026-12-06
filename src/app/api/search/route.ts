import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";
import { normalizeArabic } from "@/lib/utils";

interface BookSearchRow {
  book_id: string;
  book_title: string;
  book_author: string | null;
  chapter_id: string | null;
  snippet: string;
}

export async function GET(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const q = (request.nextUrl.searchParams.get("q") || "").trim();
    if (!q || q.length < 2) {
      return NextResponse.json({ bookResults: [], annotationResults: [] });
    }

    const normalized = normalizeArabic(q);
    // Build a safe tsquery string joining terms with &
    const tsTerms = normalized
      .split(/\s+/)
      .map((t) => t.replace(/['&|!():*<>\\]/g, ""))
      .filter(Boolean);
    const tsQuery = tsTerms.join(" & ");

    let bookResults: BookSearchRow[] = [];

    if (tsQuery) {
      bookResults = await prisma.$queryRaw<BookSearchRow[]>`
        SELECT
          bc.book_id,
          b.title AS book_title,
          b.author AS book_author,
          bc.chapter_id,
          ts_headline(
            'arabic',
            bc.text_content,
            to_tsquery('arabic', ${tsQuery}),
            'MaxWords=28, MinWords=12, StartSel=<<, StopSel=>>'
          ) AS snippet
        FROM book_contents bc
        INNER JOIN books b ON b.id = bc.book_id
        WHERE b.user_id = ${userId}
          AND (bc.search_vector @@ to_tsquery('arabic', ${tsQuery})
           OR bc.text_content ILIKE ${"%" + normalized + "%"})
        ORDER BY ts_rank(bc.search_vector, to_tsquery('arabic', ${tsQuery})) DESC
        LIMIT 30
      `;
    }

    const annotationResults = await prisma.annotation.findMany({
      where: {
        AND: [
          {
            OR: [{ book: { userId } }, { audiobook: { userId } }],
          },
          {
            OR: [
              { highlightedText: { contains: q, mode: "insensitive" } },
              { noteContent: { contains: q, mode: "insensitive" } },
            ],
          },
        ],
      },
      include: {
        book: { select: { id: true, title: true } },
        audiobook: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 20,
    });

    return NextResponse.json({
      query: q,
      bookResults: bookResults.map((r) => ({
        bookId: r.book_id,
        bookTitle: r.book_title,
        bookAuthor: r.book_author,
        chapterId: r.chapter_id,
        snippet: r.snippet,
      })),
      annotationResults: annotationResults.map((a) => ({
        id: a.id,
        bookId: a.bookId,
        bookTitle: a.book?.title ?? a.audiobook?.title ?? "Untitled",
        audiobookId: a.audiobookId,
        timestampSec: a.timestampSec,
        cfiRange: a.cfiRange,
        highlightedText: a.highlightedText,
        noteContent: a.noteContent,
        colorCode: a.colorCode,
      })),
    });
  } catch (error) {
    console.error("GET /api/search error:", error);
    return NextResponse.json({ error: "Search failed" }, { status: 500 });
  }
}
