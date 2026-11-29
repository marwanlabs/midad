import { NextResponse } from "next/server";
import { loadDictionariesFromDisk } from "@/lib/stardict";

export async function GET() {
  try {
    const data = await loadDictionariesFromDisk();
    return NextResponse.json(data);
  } catch (error) {
    console.error("GET /api/dictionaries error:", error);
    return NextResponse.json(
      { error: "Failed to load dictionaries" },
      { status: 500 }
    );
  }
}
