import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";
import { findOwnedAudiobook } from "@/lib/audiobook-access";
import { rebuildAudiobookLayout } from "@/lib/audiobook-metadata";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const userId = await getCurrentUserId();
    if (!(await findOwnedAudiobook(id, userId)))
      return NextResponse.json({ error: "Not found" }, { status: 404 });

    const count = await prisma.audiobookTrack.count({ where: { audiobookId: id } });
    if (count === 0) {
      return NextResponse.json({ error: "No tracks uploaded" }, { status: 400 });
    }

    // Normalise indexes to 0..n-1 in the order the client uploaded them.
    const tracks = await prisma.audiobookTrack.findMany({
      where: { audiobookId: id },
      orderBy: { index: "asc" },
    });
    await prisma.$transaction([
      ...tracks.map((t, i) =>
        prisma.audiobookTrack.update({ where: { id: t.id }, data: { index: -(i + 1) } })
      ),
    ]);
    await prisma.$transaction(
      tracks.map((t, i) =>
        prisma.audiobookTrack.update({ where: { id: t.id }, data: { index: i } })
      )
    );

    await rebuildAudiobookLayout(id);
    const ab = await prisma.audiobook.update({
      where: { id },
      data: { status: "ready" },
    });
    return NextResponse.json({
      audiobook: { id: ab.id, title: ab.title, totalDurationSec: ab.totalDurationSec },
    });
  } catch (error) {
    console.error("POST /api/audiobooks/[id]/finalize error:", error);
    return NextResponse.json({ error: "Failed to finalize audiobook" }, { status: 500 });
  }
}
