import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const bookId = request.nextUrl.searchParams.get("bookId");
    const annotations = await prisma.annotation.findMany({
      where: bookId ? { bookId, book: { userId } } : { book: { userId } },
      include: {
        book: { select: { id: true, title: true, author: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ annotations });
  } catch (error) {
    console.error("GET /api/annotations error:", error);
    return NextResponse.json({ error: "Failed to load annotations" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      bookId,
      cfiRange,
      highlightedText,
      noteContent,
      handwrittenData,
      noteMode,
      colorCode,
    } = body as {
      bookId?: string;
      cfiRange?: string;
      highlightedText?: string;
      noteContent?: string | null;
      handwrittenData?: string | null;
      noteMode?: string | null;
      colorCode?: string;
    };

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
