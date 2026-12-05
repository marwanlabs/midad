import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { getCurrentUserId } from "@/lib/auth";
import { findOwnedAudiobook } from "@/lib/audiobook-access";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const userId = await getCurrentUserId();
    const ab = await findOwnedAudiobook(id, userId);
    if (!ab?.coverImagePath) return NextResponse.json({ error: "No cover" }, { status: 404 });
    const buf = await fs.readFile(ab.coverImagePath);
    const type = path.extname(ab.coverImagePath) === ".png" ? "image/png" : "image/jpeg";
    return new NextResponse(buf, {
      headers: {
        "Content-Type": type,
        "Content-Length": String(buf.length),
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch {
    return NextResponse.json({ error: "Cover not found" }, { status: 404 });
  }
}
