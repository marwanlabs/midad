import { NextRequest, NextResponse } from "next/server";
import { isArabicText } from "@/lib/utils";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const text = String(body.text || "").trim();
    if (!text) {
      return NextResponse.json({ error: "text is required" }, { status: 400 });
    }

    const defaultTarget = isArabicText(text) ? "en" : "ar";
    const targetLang = String(body.targetLang || defaultTarget);
    const sourceLang = String(body.sourceLang || "auto");

    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
      sourceLang
    )}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(text)}`;

    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0",
      },
      cache: "no-store",
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: "Translation service unavailable" },
        { status: 502 }
      );
    }

    const data = await res.json();
    // Google Translate returns [[[translatedChunk, originalChunk, ...], ...], null, detectedLang]
    const chunks = Array.isArray(data?.[0]) ? data[0] : [];
    const translatedText = chunks
      .map((c: unknown) => (Array.isArray(c) ? String(c[0] || "") : ""))
      .join("")
      .trim();
    const detectedSourceLang =
      typeof data?.[2] === "string" ? data[2] : sourceLang;

    return NextResponse.json({
      translatedText,
      detectedSourceLang,
      targetLang,
    });
  } catch (error) {
    console.error("POST /api/translate error:", error);
    return NextResponse.json(
      { error: "Failed to translate text" },
      { status: 500 }
    );
  }
}
