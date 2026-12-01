import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";
import { sanitizeAiConfig } from "@/lib/ai-config";

export async function POST(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const formData = await request.formData();
    const audio = formData.get("file");
    const language = formData.get("language")?.toString().trim() || undefined;

    if (!audio || !(audio instanceof Blob)) {
      return NextResponse.json({ error: "Audio file is required" }, { status: 400 });
    }

    const row = await prisma.userSettings.findUnique({ where: { userId } });
    const aiConfig = sanitizeAiConfig(row?.aiConfig);
    const dict = aiConfig.dictation;

    if (!dict.baseUrl) {
      return NextResponse.json(
        { error: "Dictation provider is not configured. Open Settings to add your API key." },
        { status: 400 }
      );
    }
    if (dict.provider !== "openai-compatible" && !dict.apiKey) {
      return NextResponse.json(
        { error: "Please configure your Dictation API key in Settings first." },
        { status: 400 }
      );
    }

    const cleanBase = dict.baseUrl.replace(/\/+$/, "");

    if (dict.provider === "deepgram") {
      const url = new URL(`${cleanBase}/listen`);
      url.searchParams.set("model", dict.model || "nova-2");
      url.searchParams.set("smart_format", "true");
      if (language) url.searchParams.set("language", language);

      const res = await fetch(url.toString(), {
        method: "POST",
        headers: {
          Authorization: `Token ${dict.apiKey}`,
          "Content-Type": audio.type || "audio/webm",
        },
        body: Buffer.from(await audio.arrayBuffer()),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return NextResponse.json(
          { error: data.err_msg || data.error || `Deepgram error (${res.status})` },
          { status: res.status }
        );
      }

      const text: string =
        data?.results?.channels?.[0]?.alternatives?.[0]?.transcript || "";
      return NextResponse.json({ text: text.trim() });
    }

    // Groq, OpenAI, or Self-Hosted OpenAI-Compatible (/audio/transcriptions)
    const upstreamForm = new FormData();
    const originalName =
      "name" in audio && typeof audio.name === "string" && audio.name
        ? audio.name
        : "";
    const ext = audio.type.includes("mp4") || audio.type.includes("m4a")
      ? "m4a"
      : audio.type.includes("ogg")
        ? "ogg"
        : audio.type.includes("wav")
          ? "wav"
          : audio.type.includes("mpeg") || audio.type.includes("mp3")
            ? "mp3"
            : "webm";
    upstreamForm.append("file", audio, originalName || `dictation.${ext}`);
    upstreamForm.append("model", dict.model || "whisper-1");
    if (language) upstreamForm.append("language", language);

    const headers: Record<string, string> = {};
    if (dict.apiKey) {
      headers.Authorization = `Bearer ${dict.apiKey}`;
    }

    const res = await fetch(`${cleanBase}/audio/transcriptions`, {
      method: "POST",
      headers,
      body: upstreamForm,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg =
        data?.error?.message ||
        data?.error ||
        `Transcription failed (${res.status})`;
      return NextResponse.json({ error: msg }, { status: res.status });
    }

    return NextResponse.json({ text: String(data.text || "").trim() });
  } catch (error) {
    console.error("POST /api/ai/transcribe error:", error);
    return NextResponse.json(
      { error: "Failed to transcribe audio. Check your provider URL and API key." },
      { status: 500 }
    );
  }
}
