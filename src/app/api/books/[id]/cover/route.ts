import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { prisma } from "@/lib/db";

const MIME_MAP: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
};

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const book = await prisma.book.findUnique({
      where: { id },
      select: { coverImagePath: true },
    });

    if (!book?.coverImagePath) {
      return NextResponse.json({ error: "Cover not found" }, { status: 404 });
    }

    const buffer = await fs.readFile(book.coverImagePath);
    const ext = path.extname(book.coverImagePath).toLowerCase();
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": MIME_MAP[ext] || "image/jpeg",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "Cover not found" }, { status: 404 });
  }
}
