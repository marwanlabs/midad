import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(request: NextRequest) {
  try {
    const q = (request.nextUrl.searchParams.get("q") || "").trim();
    const masteredParam = request.nextUrl.searchParams.get("mastered");
    const bookId = request.nextUrl.searchParams.get("bookId");

    const where: Record<string, unknown> = {};
    if (q) {
      where.OR = [
        { word: { contains: q, mode: "insensitive" } },
        { translation: { contains: q, mode: "insensitive" } },
        { contextSentence: { contains: q, mode: "insensitive" } },
      ];
    }
    if (masteredParam === "true") where.mastered = true;
    if (masteredParam === "false") where.mastered = false;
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
    } = body as {
      bookId?: string | null;
      word?: string;
      contextSentence?: string;
      translation?: string;
      sourceLanguage?: string;
      targetLanguage?: string;
    };

    if (!word || !translation) {
      return NextResponse.json(
        { error: "word and translation are required" },
        { status: 400 }
      );
    }

    const item = await prisma.vocabularyBuilder.create({
      data: {
        bookId: bookId || null,
        word: word.trim().slice(0, 255),
        contextSentence: contextSentence?.trim() || null,
        translation: translation.trim(),
        sourceLanguage: sourceLanguage || null,
        targetLanguage: targetLanguage || null,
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
