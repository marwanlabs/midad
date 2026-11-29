import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { ensureDir, getDictionaryStorageDir } from "@/lib/storage";

const ALLOWED_EXTENSIONS = [".ifo", ".idx", ".dict", ".dz", ".json", ".tsv"];

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const files = formData.getAll("files");

    if (!files || files.length === 0) {
      return NextResponse.json({ error: "No dictionary files provided" }, { status: 400 });
    }

    const dir = getDictionaryStorageDir();
    await ensureDir(dir);

    const savedFiles: string[] = [];

    for (const item of files) {
      if (!(item instanceof File)) continue;
      const safeName = path.basename(item.name).replace(/[^a-zA-Z0-9._\-\u0600-\u06FF ]/g, "_");
      const ext = path.extname(safeName).toLowerCase();
      if (!ALLOWED_EXTENSIONS.includes(ext)) {
        continue;
      }

      const buf = Buffer.from(await item.arrayBuffer());

      // Convert TSV (word\tdefinition) to JSON automatically so stardict.ts loads it cleanly
      if (ext === ".tsv") {
        const lines = buf.toString("utf-8").split(/\r?\n/);
        const entries: Array<{ word: string; definition: string }> = [];
        for (const line of lines) {
          const [w, ...rest] = line.split("\t");
          const def = rest.join("\t").trim();
          if (w?.trim() && def) {
            entries.push({ word: w.trim(), definition: def });
          }
        }
        const jsonName = safeName.replace(/\.tsv$/i, ".json");
        await fs.writeFile(
          path.join(dir, jsonName),
          JSON.stringify(entries, null, 2),
          "utf-8"
        );
        savedFiles.push(jsonName);
      } else {
        await fs.writeFile(path.join(dir, safeName), buf);
        savedFiles.push(safeName);
      }
    }

    if (savedFiles.length === 0) {
      return NextResponse.json(
        { error: "No supported dictionary files (.ifo, .idx, .dict, .dict.dz, .json, .tsv)" },
        { status: 400 }
      );
    }

    return NextResponse.json({
      savedFiles,
      storageDir: dir,
    });
  } catch (error) {
    console.error("POST /api/dictionaries/upload error:", error);
    return NextResponse.json(
      { error: "Failed to upload dictionary files" },
      { status: 500 }
    );
  }
}
