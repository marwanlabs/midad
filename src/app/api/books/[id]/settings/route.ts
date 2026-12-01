import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";
import {
  EMPTY_BOOK_READER_SETTINGS,
  sanitizeBookColorOverrides,
  type BookReaderSettings,
} from "@/lib/reader-config";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: bookId } = await context.params;
    const userId = await getCurrentUserId();
    const book = await prisma.book.findFirst({
      where: { id: bookId, userId },
      include: { bookSettings: true },
    });
    if (!book) {
      return NextResponse.json({ error: "Book not found" }, { status: 404 });
    }
    if (!book.bookSettings) {
      return NextResponse.json({ settings: EMPTY_BOOK_READER_SETTINGS });
    }
    const row = book.bookSettings;
    const settings: BookReaderSettings = {
      highlightColorOverrides: sanitizeBookColorOverrides(row.highlightColorOverrides),
      showClock: row.showClock,
      pageTurnAnimation: row.pageTurnAnimation,
      defaultNoteMode:
        row.defaultNoteMode === "handwritten" || row.defaultNoteMode === "text"
          ? row.defaultNoteMode
          : null,
    };
    return NextResponse.json({ settings });
  } catch (error) {
    console.error("GET /api/books/[id]/settings error:", error);
    return NextResponse.json(
      { error: "Failed to load book settings" },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: bookId } = await context.params;
    const userId = await getCurrentUserId();
    const book = await prisma.book.findFirst({
      where: { id: bookId, userId },
      select: { id: true },
    });
    if (!book) {
      return NextResponse.json({ error: "Book not found" }, { status: 404 });
    }

    const body = (await request.json()) as Partial<BookReaderSettings>;
    const highlightColorOverrides = sanitizeBookColorOverrides(
      body.highlightColorOverrides
    );
    const showClock = typeof body.showClock === "boolean" ? body.showClock : null;
    const pageTurnAnimation =
      typeof body.pageTurnAnimation === "boolean" ? body.pageTurnAnimation : null;
    const defaultNoteMode =
      body.defaultNoteMode === "handwritten" || body.defaultNoteMode === "text"
        ? body.defaultNoteMode
        : null;

    const jsonVal = highlightColorOverrides
      ? (highlightColorOverrides as unknown as Prisma.InputJsonValue)
      : Prisma.DbNull;

    const saved = await prisma.bookSettings.upsert({
      where: { bookId },
      update: {
        highlightColorOverrides: jsonVal,
        showClock,
        pageTurnAnimation,
        defaultNoteMode,
      },
      create: {
        bookId,
        highlightColorOverrides: jsonVal,
        showClock,
        pageTurnAnimation,
        defaultNoteMode,
      },
    });

    const settings: BookReaderSettings = {
      highlightColorOverrides: sanitizeBookColorOverrides(
        saved.highlightColorOverrides
      ),
      showClock: saved.showClock,
      pageTurnAnimation: saved.pageTurnAnimation,
      defaultNoteMode:
        saved.defaultNoteMode === "handwritten" || saved.defaultNoteMode === "text"
          ? saved.defaultNoteMode
          : null,
    };

    return NextResponse.json({ settings });
  } catch (error) {
    console.error("PUT /api/books/[id]/settings error:", error);
    return NextResponse.json(
      { error: "Failed to save book settings" },
      { status: 500 }
    );
  }
}
