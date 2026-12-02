import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();

    const annotation = await prisma.annotation.update({
      where: { id },
      data: {
        noteContent:
          body.noteContent === null
            ? null
            : typeof body.noteContent === "string"
              ? body.noteContent.trim() || null
              : undefined,
        handwrittenData:
          body.handwrittenData === null
            ? null
            : typeof body.handwrittenData === "string"
              ? body.handwrittenData.trim() || null
              : undefined,
        noteMode:
          body.noteMode === "handwritten" || body.noteMode === "text"
            ? body.noteMode
            : undefined,
        colorCode: typeof body.colorCode === "string" ? body.colorCode : undefined,
        archivedFromReview:
          typeof body.archivedFromReview === "boolean"
            ? body.archivedFromReview
            : undefined,
      },
    });

    return NextResponse.json({ annotation });
  } catch (error) {
    console.error("PATCH /api/annotations/[id] error:", error);
    return NextResponse.json({ error: "Failed to update annotation" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await prisma.annotation.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/annotations/[id] error:", error);
    return NextResponse.json({ error: "Failed to delete annotation" }, { status: 500 });
  }
}
