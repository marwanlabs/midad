import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const q = (request.nextUrl.searchParams.get("q") || "").trim();
    const masteredParam = request.nextUrl.searchParams.get("mastered");
    const sourceParam = request.nextUrl.searchParams.get("source");
    const bookId = request.nextUrl.searchParams.get("bookId");

    const where: Record<string, unknown> = { userId };
    if (q) {
      where.OR = [
        { word: { contains: q, mode: "insensitive" } },
        { translation: { contains: q, mode: "insensitive" } },
        { contextSentence: { contains: q, mode: "insensitive" } },
      ];
    }
    if (masteredParam === "true") where.mastered = true;
    if (masteredParam === "false") where.mastered = false;
    if (sourceParam === "auto" || sourceParam === "manual") {
      where.source = sourceParam;
    }
    if (bookId) where.bookId = bookId;

    const items = await prisma.vocabularyBuilder.findMany({
      where,
      include: {
        book: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ items });
  } catch (error) {
    console.error("GET /api/vocabulary error:", error);
    return NextResponse.json({ error: "Failed to load vocabulary" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      bookId,
      word,
      contextSentence,
      translation,
      sourceLanguage,
      targetLanguage,
      source,
    } = body as {
      bookId?: string | null;
      word?: string;
      contextSentence?: string;
      translation?: string;
      sourceLanguage?: string;
      targetLanguage?: string;
      source?: "auto" | "manual";
    };

    if (!word || !translation) {
      return NextResponse.json(
        { error: "word and translation are required" },
        { status: 400 }
      );
    }

    const userId = await getCurrentUserId();
    const cleanWord = word.trim().slice(0, 255);
    const entrySource = source === "manual" ? "manual" : "auto";

    // Avoid duplicate auto-saved entries for the same word in the same book
    if (entrySource === "auto") {
      const existing = await prisma.vocabularyBuilder.findFirst({
        where: {
          userId,
          word: { equals: cleanWord, mode: "insensitive" },
          bookId: bookId || null,
          source: "auto",
        },
        include: { book: { select: { id: true, title: true } } },
      });
      if (existing) {
        return NextResponse.json({ item: existing, deduplicated: true }, { status: 200 });
      }
    }

    const item = await prisma.vocabularyBuilder.create({
      data: {
        userId,
        bookId: bookId || null,
        word: cleanWord,
        contextSentence: contextSentence?.trim() || null,
        translation: translation.trim(),
        sourceLanguage: sourceLanguage || null,
        targetLanguage: targetLanguage || null,
        source: entrySource,
      },
      include: {
        book: { select: { id: true, title: true } },
      },
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    console.error("POST /api/vocabulary error:", error);
    return NextResponse.json({ error: "Failed to save vocabulary word" }, { status: 500 });
  }
}
