import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const userId = await getCurrentUserId();
    const book = await prisma.book.findFirst({
      where: { id, userId },
      include: {
        progress: true,
        deviceProgresses: {
          orderBy: { updatedAt: "desc" },
          include: {
            device: {
              select: {
                id: true,
                name: true,
                platform: true,
              },
            },
          },
        },
        annotations: { orderBy: { createdAt: "desc" } },
        bookSettings: true,
      },
    });

    if (!book) {
      return NextResponse.json({ error: "Book not found" }, { status: 404 });
    }

    return NextResponse.json({
      book: {
        id: book.id,
        title: book.title,
        author: book.author,
        language: book.language || "en",
        hasCover: Boolean(book.coverImagePath),
        progress: book.progress
          ? {
              currentCfi: book.progress.currentCfi,
              progressPercentage: Number(book.progress.progressPercentage ?? 0),
              updatedAt: book.progress.updatedAt,
            }
          : null,
        deviceProgresses: book.deviceProgresses.map((dp) => ({
          deviceId: dp.deviceId,
          deviceName: dp.device.name,
          platform: dp.device.platform || "desktop",
          currentCfi: dp.currentCfi,
          progressPercentage: Number(dp.progressPercentage ?? 0),
          updatedAt: dp.updatedAt,
        })),
        annotations: book.annotations,
        bookSettings: book.bookSettings
          ? {
              highlightColorOverrides: book.bookSettings.highlightColorOverrides,
              showClock: book.bookSettings.showClock,
              pageTurnAnimation: book.bookSettings.pageTurnAnimation,
              defaultNoteMode: book.bookSettings.defaultNoteMode,
            }
          : null,
      },
    });
  } catch (error) {
    console.error("GET /api/books/[id] error:", error);
    return NextResponse.json({ error: "Failed to fetch book" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const userId = await getCurrentUserId();
    const book = await prisma.book.findFirst({ where: { id, userId } });
    if (!book) {
      return NextResponse.json({ error: "Book not found" }, { status: 404 });
    }

    await prisma.book.delete({ where: { id } });

    // Clean up local files best-effort
    await fs.unlink(book.epubFilePath).catch(() => {});
    if (book.coverImagePath) {
      await fs.unlink(book.coverImagePath).catch(() => {});
    }

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/books/[id] error:", error);
    return NextResponse.json({ error: "Failed to delete book" }, { status: 500 });
  }
}
