import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";
import { ensureDir, getEpubStorageDir } from "@/lib/storage";
import { parseEpubBuffer } from "@/lib/epub-parser";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "No EPUB file provided" }, { status: 400 });
    }

    if (!file.name.toLowerCase().endsWith(".epub")) {
      return NextResponse.json(
        { error: "Only .epub files are supported" },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const storageDir = getEpubStorageDir();
    await ensureDir(storageDir);

    const fileId = crypto.randomUUID();
    const epubFilename = `${fileId}.epub`;
    const epubFilePath = path.join(storageDir, epubFilename);
    await fs.writeFile(epubFilePath, buffer);

    // Parse metadata, cover, and chapters
    const parsed = await parseEpubBuffer(buffer, file.name);

    let coverImagePath: string | null = null;
    if (parsed.coverBuffer && parsed.coverExt) {
      const coverFilename = `${fileId}_cover${parsed.coverExt}`;
      coverImagePath = path.join(storageDir, coverFilename);
      await fs.writeFile(coverImagePath, parsed.coverBuffer);
    }

    // Insert book record scoped to current user
    const userId = await getCurrentUserId();
    const book = await prisma.book.create({
      data: {
        userId,
        title: parsed.title,
        author: parsed.author,
        epubFilePath,
        coverImagePath,
        language: parsed.language,
      },
    });

    // Index extracted chapter text into book_contents (triggers PG Arabic FTS vector)
    if (parsed.chapters.length > 0) {
      await prisma.bookContent.createMany({
        data: parsed.chapters.map((ch) => ({
          bookId: book.id,
          chapterId: ch.chapterId,
          textContent: ch.textContent,
        })),
      });
    }

    return NextResponse.json(
      {
        book: {
          id: book.id,
          title: book.title,
          author: book.author,
          language: book.language,
          hasCover: Boolean(book.coverImagePath),
          chaptersIndexed: parsed.chapters.length,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/books/upload error:", error);
    return NextResponse.json(
      { error: "Failed to upload and process EPUB file" },
      { status: 500 }
    );
  }
}
