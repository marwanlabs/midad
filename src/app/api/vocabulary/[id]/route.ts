import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();

    const item = await prisma.vocabularyBuilder.update({
      where: { id },
      data: {
        mastered: typeof body.mastered === "boolean" ? body.mastered : undefined,
        translation: typeof body.translation === "string" ? body.translation : undefined,
      },
    });

    return NextResponse.json({ item });
  } catch (error) {
    console.error("PATCH /api/vocabulary/[id] error:", error);
    return NextResponse.json({ error: "Failed to update vocabulary item" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await prisma.vocabularyBuilder.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/vocabulary/[id] error:", error);
    return NextResponse.json({ error: "Failed to delete vocabulary item" }, { status: 500 });
  }
}
