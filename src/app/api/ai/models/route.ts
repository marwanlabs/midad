import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      kind?: "dictation" | "llm";
      provider?: string;
      baseUrl?: string;
      apiKey?: string;
    };

    const kind = body.kind === "dictation" ? "dictation" : "llm";
    const provider = body.provider || "";
    const baseUrl = (body.baseUrl || "").trim().replace(/\/+$/, "");
    const apiKey = (body.apiKey || "").trim();

    if (!baseUrl) {
      return NextResponse.json({ ok: false, error: "Base URL is required" });
    }

    if (provider === "deepgram") {
      return NextResponse.json({
        ok: true,
        models: ["nova-3", "nova-2", "nova-2-general", "whisper-large", "enhanced", "base"],
      });
    }

    if (provider === "ollama") {
      const res = await fetch(`${baseUrl}/api/tags`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return NextResponse.json({
          ok: false,
          error: data?.error || `Ollama HTTP ${res.status}`,
        });
      }
      const models: string[] = Array.isArray(data.models)
        ? data.models
            .map((m: { name?: string }) => m.name)
            .filter((n: unknown): n is string => typeof n === "string" && n.length > 0)
        : [];
      return NextResponse.json({ ok: true, models });
    }

    if (provider === "anthropic") {
      if (!apiKey) {
        return NextResponse.json({ ok: false, error: "Anthropic API key is required" });
      }
      const res = await fetch(`${baseUrl}/models`, {
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return NextResponse.json({
          ok: false,
          error: data?.error?.message || `Anthropic HTTP ${res.status}`,
        });
      }
      const models: string[] = Array.isArray(data.data)
        ? data.data
            .map((m: { id?: string }) => m.id)
            .filter((id: unknown): id is string => typeof id === "string" && id.length > 0)
        : [];
      return NextResponse.json({ ok: true, models });
    }

    // OpenAI-compatible (/models) — OpenAI, Groq, OpenRouter, vLLM, LM Studio, Faster-Whisper, etc.
    const headers: Record<string, string> = {};
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    const res = await fetch(`${baseUrl}/models`, { headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json({
        ok: false,
        error:
          data?.error?.message ||
          data?.error ||
          `HTTP ${res.status} — could not list models`,
      });
    }

    const rawList = Array.isArray(data.data)
      ? data.data
      : Array.isArray(data.models)
        ? data.models
        : [];

    let models: string[] = rawList
      .map((m: { id?: string; name?: string }) => m.id || m.name)
      .filter((id: unknown): id is string => typeof id === "string" && id.length > 0);

    models = Array.from(new Set(models)).sort((a, b) => a.localeCompare(b));

    if (kind === "dictation") {
      // Float whisper/transcribe/audio models to the top
      const isAudio = (id: string) => /whisper|transcribe|audio|stt|speech/i.test(id);
      models.sort((a, b) => {
        const aAud = isAudio(a) ? 0 : 1;
        const bAud = isAudio(b) ? 0 : 1;
        return aAud - bAud || a.localeCompare(b);
      });
    }

    return NextResponse.json({ ok: true, models });
  } catch (error) {
    return NextResponse.json({
      ok: false,
      error:
        error instanceof Error ? error.message : "Network error while fetching models",
    });
  }
}
