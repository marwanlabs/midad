import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await getCurrentUserId();
    const { id } = await context.params;
    const body = await request.json();
    const cleanLabel =
      typeof body.label === "string" ? body.label.trim().slice(0, 255) || null : null;

    const existing = await prisma.bookmark.findFirst({
      where: {
        id,
        OR: [{ book: { userId } }, { audiobook: { userId } }],
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "Bookmark not found" }, { status: 404 });
    }

    const bookmark = await prisma.bookmark.update({
      where: { id },
      data: { label: cleanLabel },
      include: {
        book: { select: { id: true, title: true, author: true } },
        audiobook: { select: { id: true, title: true, author: true } },
      },
    });

    return NextResponse.json({
      bookmark: {
        id: bookmark.id,
        bookId: bookmark.bookId,
        book: bookmark.book,
        audiobookId: bookmark.audiobookId,
        audiobook: bookmark.audiobook,
        cfi: bookmark.cfi,
        timestampSec: bookmark.timestampSec,
        label: bookmark.label,
        chapterTitle: bookmark.chapterTitle,
        progressPercentage: Number(bookmark.progressPercentage ?? 0),
        createdAt: bookmark.createdAt,
      },
    });
  } catch (error) {
    console.error("PATCH /api/bookmarks/[id] error:", error);
    return NextResponse.json({ error: "Failed to rename bookmark" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await prisma.bookmark.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/bookmarks/[id] error:", error);
    return NextResponse.json({ error: "Failed to delete bookmark" }, { status: 500 });
  }
}
