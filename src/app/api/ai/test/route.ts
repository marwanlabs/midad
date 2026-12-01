import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      kind?: "dictation" | "llm";
      provider?: string;
      baseUrl?: string;
      apiKey?: string;
      model?: string;
    };

    const kind = body.kind === "dictation" ? "dictation" : "llm";
    const provider = body.provider || "";
    const baseUrl = (body.baseUrl || "").trim().replace(/\/+$/, "");
    const apiKey = (body.apiKey || "").trim();
    const model = (body.model || "").trim();

    if (!baseUrl) {
      return NextResponse.json({ ok: false, error: "Base URL is required" });
    }

    if (kind === "dictation") {
      if (provider !== "openai-compatible" && !apiKey) {
        return NextResponse.json({ ok: false, error: "API key is required" });
      }

      if (provider === "deepgram") {
        const res = await fetch(`${baseUrl}/projects`, {
          headers: { Authorization: `Token ${apiKey}` },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return NextResponse.json({
            ok: false,
            error: data.err_msg || data.error || `HTTP ${res.status}`,
          });
        }
        return NextResponse.json({
          ok: true,
          message: `Connected to Deepgram (${model || "nova-2"})`,
        });
      }

      // Groq, OpenAI, or Self-Hosted OpenAI-Compatible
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
            `HTTP ${res.status} — check API key or Base URL`,
        });
      }
      return NextResponse.json({
        ok: true,
        message: `Connected! Ready to transcribe with ${model || "default model"}`,
      });
    }

    // LLM Test
    if (provider === "anthropic") {
      if (!apiKey) {
        return NextResponse.json({ ok: false, error: "Anthropic API key is required" });
      }
      const res = await fetch(`${baseUrl}/messages`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: model || "claude-3-5-haiku-latest",
          max_tokens: 1,
          messages: [{ role: "user", content: "hi" }],
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return NextResponse.json({
          ok: false,
          error: data?.error?.message || `Anthropic HTTP ${res.status}`,
        });
      }
      return NextResponse.json({
        ok: true,
        message: `Connected to Anthropic (${model})`,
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
      const models: Array<{ name?: string }> = Array.isArray(data.models)
        ? data.models
        : [];
      const hasModel =
        !model ||
        models.some((m) => m.name === model || m.name?.startsWith(`${model}:`));
      if (!hasModel) {
        return NextResponse.json({
          ok: false,
          error: `Connected to Ollama, but model "${model}" was not found locally.`,
        });
      }
      return NextResponse.json({
        ok: true,
        message: `Connected to Ollama (${model || `${models.length} models`})`,
      });
    }

    // OpenAI-Compatible LLM
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: model || "gpt-4o-mini",
        max_tokens: 1,
        messages: [{ role: "user", content: "hi" }],
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json({
        ok: false,
        error:
          data?.error?.message ||
          data?.error ||
          `HTTP ${res.status} — check API key, Base URL, or model name`,
      });
    }
    return NextResponse.json({
      ok: true,
      message: `Connected! Model "${model || "default"}" responded.`,
    });
  } catch (error) {
    return NextResponse.json({
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Network error — could not reach endpoint",
    });
  }
}
