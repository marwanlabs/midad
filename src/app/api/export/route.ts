import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";

function escapeCsv(value: string | null | undefined): string {
  const str = (value ?? "").replace(/\r?\n/g, " ");
  if (str.includes(",") || str.includes('"')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const format = (request.nextUrl.searchParams.get("format") || "markdown").toLowerCase();
    const scope = (request.nextUrl.searchParams.get("scope") || "all").toLowerCase();

    const [annotations, vocabulary] = await Promise.all([
      scope === "vocabulary"
        ? Promise.resolve([])
        : prisma.annotation.findMany({
            where: {
              OR: [{ book: { userId } }, { audiobook: { userId } }],
            },
            include: {
              book: { select: { title: true, author: true } },
              audiobook: { select: { title: true, author: true } },
            },
            orderBy: { createdAt: "desc" },
          }),
      scope === "annotations"
        ? Promise.resolve([])
        : prisma.vocabularyBuilder.findMany({
            where: { userId },
            include: { book: { select: { title: true } } },
            orderBy: { createdAt: "desc" },
          }),
    ]);

    const dateStamp = new Date().toISOString().slice(0, 10);

    if (format === "json") {
      const backup = {
        version: 1,
        exportedAt: new Date().toISOString(),
        scope,
        annotations: annotations.map((a) => ({
          bookTitle: a.book?.title ?? a.audiobook?.title ?? "Untitled",
          bookAuthor: a.book?.author ?? a.audiobook?.author ?? null,
          cfiRange: a.cfiRange,
          timestampSec: a.timestampSec,
          highlightedText: a.highlightedText,
          noteContent: a.noteContent,
          colorCode: a.colorCode,
          createdAt: a.createdAt.toISOString(),
        })),
        vocabulary: vocabulary.map((v) => ({
          bookTitle: v.book?.title || null,
          word: v.word,
          translation: v.translation,
          contextSentence: v.contextSentence,
          sourceLanguage: v.sourceLanguage,
          targetLanguage: v.targetLanguage,
          mastered: Boolean(v.mastered),
          source: v.source || "auto",
          createdAt: v.createdAt.toISOString(),
        })),
      };

      return new NextResponse(JSON.stringify(backup, null, 2), {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="maktaba-${scope}-${dateStamp}.json"`,
        },
      });
    }

    if (format === "csv") {
      const rows: string[] = [];
      if (scope === "vocabulary") {
        rows.push("Word,Definition,Context,Book,SourceLang,TargetLang,Mastered,CreatedAt");
        for (const v of vocabulary) {
          rows.push(
            [
              escapeCsv(v.word),
              escapeCsv(v.translation),
              escapeCsv(v.contextSentence),
              escapeCsv(v.book?.title),
              escapeCsv(v.sourceLanguage),
              escapeCsv(v.targetLanguage),
              v.mastered ? "Yes" : "No",
              v.createdAt.toISOString(),
            ].join(",")
          );
        }
      } else if (scope === "annotations") {
        rows.push("Book,Author,Color,Highlight,Note,CFI,CreatedAt");
        for (const a of annotations) {
          rows.push(
            [
              escapeCsv(a.book?.title ?? a.audiobook?.title ?? "Untitled"),
              escapeCsv(a.book?.author ?? a.audiobook?.author ?? null),
              escapeCsv(a.colorCode),
              escapeCsv(a.highlightedText),
              escapeCsv(a.noteContent),
              escapeCsv(a.cfiRange ?? (a.timestampSec != null ? `t=${Math.floor(a.timestampSec)}s` : null)),
              a.createdAt.toISOString(),
            ].join(",")
          );
        }
      } else {
        rows.push("Type,Book,Primary,Secondary,ContextOrNote,CreatedAt");
        for (const a of annotations) {
          rows.push(
            [
              "Highlight",
              escapeCsv(a.book?.title ?? a.audiobook?.title ?? "Untitled"),
              escapeCsv(a.highlightedText),
              escapeCsv(a.colorCode),
              escapeCsv(a.noteContent),
              a.createdAt.toISOString(),
            ].join(",")
          );
        }
        for (const v of vocabulary) {
          rows.push(
            [
              "Vocabulary",
              escapeCsv(v.book?.title),
              escapeCsv(v.word),
              escapeCsv(v.translation),
              escapeCsv(v.contextSentence),
              v.createdAt.toISOString(),
            ].join(",")
          );
        }
      }

      // Add UTF-8 BOM for proper Arabic display in Excel/Anki
      const csvContent = "\uFEFF" + rows.join("\n");
      return new NextResponse(csvContent, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="maktaba-${scope}-${dateStamp}.csv"`,
        },
      });
    }

    // Markdown export (Obsidian / Zettelkasten ready)
    const lines: string[] = [
      `# Maktaba Export (${dateStamp})`,
      "",
    ];

    if (annotations.length > 0) {
      lines.push("## Highlights & Notes", "");
      for (const a of annotations) {
        const sourceTitle = a.book?.title ?? a.audiobook?.title ?? "Untitled";
        const sourceAuthor = a.book?.author ?? a.audiobook?.author ?? null;
        lines.push(`### ${sourceTitle}${sourceAuthor ? ` — ${sourceAuthor}` : ""}`);
        lines.push(`> ${a.highlightedText}`);
        if (a.noteContent) {
          lines.push("", `**Note:** ${a.noteContent}`);
        }
        lines.push(`- *Color:* \`${a.colorCode || "yellow"}\` | *Date:* ${a.createdAt.toISOString().slice(0, 10)}`, "");
      }
    }

    if (vocabulary.length > 0) {
      lines.push("## Vocabulary Builder", "");
      for (const v of vocabulary) {
        lines.push(`- **${v.word}** — ${v.translation}`);
        if (v.contextSentence) {
          lines.push(`  - *Context:* "${v.contextSentence}"`);
        }
        if (v.book?.title) {
          lines.push(`  - *Source:* ${v.book.title}`);
        }
      }
      lines.push("");
    }

    if (annotations.length === 0 && vocabulary.length === 0) {
      lines.push("_No records found for this export scope._");
    }

    return new NextResponse(lines.join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="maktaba-${scope}-${dateStamp}.md"`,
      },
    });
  } catch (error) {
    console.error("GET /api/export error:", error);
    return NextResponse.json({ error: "Export failed" }, { status: 500 });
  }
}
