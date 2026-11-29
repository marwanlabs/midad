import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      result.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "No backup file provided" }, { status: 400 });
    }

    const rawText = (await file.text()).replace(/^\uFEFF/, "").trim();
    const filename = file.name.toLowerCase();

    // Map existing user books by lowercase title for linking annotations/vocab
    const userBooks = await prisma.book.findMany({
      where: { userId },
      select: { id: true, title: true },
    });
    const bookByTitle = new Map<string, string>();
    for (const b of userBooks) {
      bookByTitle.set(b.title.trim().toLowerCase(), b.id);
    }

    let importedVocabulary = 0;
    let importedAnnotations = 0;

    if (filename.endsWith(".json")) {
      const parsed = JSON.parse(rawText) as {
        vocabulary?: Array<{
          bookTitle?: string | null;
          word?: string;
          translation?: string;
          contextSentence?: string | null;
          sourceLanguage?: string | null;
          targetLanguage?: string | null;
          mastered?: boolean;
          source?: string;
        }>;
        annotations?: Array<{
          bookTitle?: string;
          cfiRange?: string;
          highlightedText?: string;
          noteContent?: string | null;
          colorCode?: string | null;
        }>;
      };

      if (Array.isArray(parsed.vocabulary)) {
        for (const v of parsed.vocabulary) {
          if (!v.word || !v.translation) continue;
          const bookId = v.bookTitle
            ? bookByTitle.get(v.bookTitle.trim().toLowerCase()) || null
            : null;
          await prisma.vocabularyBuilder.create({
            data: {
              userId,
              bookId,
              word: v.word.slice(0, 255),
              translation: v.translation,
              contextSentence: v.contextSentence || null,
              sourceLanguage: v.sourceLanguage || null,
              targetLanguage: v.targetLanguage || null,
              mastered: Boolean(v.mastered),
              source: v.source === "manual" ? "manual" : "auto",
            },
          });
          importedVocabulary++;
        }
      }

      if (Array.isArray(parsed.annotations)) {
        for (const a of parsed.annotations) {
          if (!a.bookTitle || !a.cfiRange || !a.highlightedText) continue;
          const bookId = bookByTitle.get(a.bookTitle.trim().toLowerCase());
          if (!bookId) continue;
          await prisma.annotation.create({
            data: {
              bookId,
              cfiRange: a.cfiRange,
              highlightedText: a.highlightedText,
              noteContent: a.noteContent || null,
              colorCode: a.colorCode || "yellow",
            },
          });
          importedAnnotations++;
        }
      }
    } else if (filename.endsWith(".csv")) {
      const lines = rawText.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length < 2) {
        return NextResponse.json({ error: "CSV file has no data rows" }, { status: 400 });
      }
      const headers = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());

      for (const line of lines.slice(1)) {
        const cols = parseCsvLine(line);
        const get = (name: string) => {
          const idx = headers.indexOf(name);
          return idx >= 0 ? (cols[idx] || "").trim() : "";
        };

        // Vocabulary CSV: Word,Definition,Context,Book,...
        const word = get("word") || (get("type").toLowerCase() === "vocabulary" ? get("primary") : "");
        const def = get("definition") || (get("type").toLowerCase() === "vocabulary" ? get("secondary") : "");
        if (word && def) {
          const bookTitle = get("book");
          const bookId = bookTitle
            ? bookByTitle.get(bookTitle.toLowerCase()) || null
            : null;
          await prisma.vocabularyBuilder.create({
            data: {
              userId,
              bookId,
              word: word.slice(0, 255),
              translation: def,
              contextSentence: get("context") || get("contextornote") || null,
              sourceLanguage: get("sourcelang") || null,
              targetLanguage: get("targetlang") || null,
              mastered: get("mastered").toLowerCase() === "yes",
              source: "manual",
            },
          });
          importedVocabulary++;
        }
      }
    } else {
      return NextResponse.json(
        { error: "Only .json and .csv backup files are supported" },
        { status: 400 }
      );
    }

    return NextResponse.json({
      importedVocabulary,
      importedAnnotations,
    });
  } catch (error) {
    console.error("POST /api/import error:", error);
    return NextResponse.json({ error: "Failed to import backup" }, { status: 500 });
  }
}
