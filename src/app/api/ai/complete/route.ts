import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";
import { sanitizeAiConfig, type LlmConfig } from "@/lib/ai-config";

async function callLlm(
  llm: LlmConfig,
  systemPrompt: string,
  userMessage: string
): Promise<{ text?: string; error?: string; status?: number }> {
  const cleanBase = llm.baseUrl.replace(/\/+$/, "");

  if (llm.provider === "anthropic") {
    if (!llm.apiKey) {
      return { error: "Please configure your Anthropic API key in Settings.", status: 400 };
    }
    const res = await fetch(`${cleanBase}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": llm.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: llm.model || "claude-3-5-haiku-latest",
        max_tokens: 1024,
        system: systemPrompt,
        messages: [{ role: "user", content: userMessage }],
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        error: data?.error?.message || `Anthropic error (${res.status})`,
        status: res.status,
      };
    }
    const text = Array.isArray(data.content)
      ? data.content
          .filter((b: { type?: string }) => b.type === "text")
          .map((b: { text?: string }) => b.text || "")
          .join("\n")
          .trim()
      : "";
    return { text };
  }

  if (llm.provider === "ollama") {
    const res = await fetch(`${cleanBase}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: llm.model || "llama3.2",
        stream: false,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userMessage },
        ],
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        error: data?.error || `Ollama error (${res.status})`,
        status: res.status,
      };
    }
    return { text: String(data?.message?.content || "").trim() };
  }

  // OpenAI-Compatible (OpenAI, Groq, OpenRouter, Together, vLLM, LM Studio, Ollama /v1, etc.)
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (llm.apiKey) {
    headers.Authorization = `Bearer ${llm.apiKey}`;
  }

  const res = await fetch(`${cleanBase}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: llm.model || "gpt-4o-mini",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userMessage },
      ],
      temperature: 0.4,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      error: data?.error?.message || data?.error || `AI provider error (${res.status})`,
      status: res.status,
    };
  }
  const text = String(data?.choices?.[0]?.message?.content || "").trim();
  return { text };
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    const body = (await request.json()) as {
      task?: "improve" | "explain";
      text?: string;
      context?: string;
      styleId?: string;
    };

    const task = body.task === "explain" ? "explain" : "improve";
    const text = body.text?.trim();
    if (!text) {
      return NextResponse.json({ error: "Text is required" }, { status: 400 });
    }

    const row = await prisma.userSettings.findUnique({ where: { userId } });
    const aiConfig = sanitizeAiConfig(row?.aiConfig);

    const llm =
      task === "explain" && aiConfig.useSeparateExplainLlm
        ? aiConfig.explainLlm
        : aiConfig.improveLlm;

    if (!llm.baseUrl) {
      return NextResponse.json(
        { error: "AI provider is not configured. Open Settings to configure your API key." },
        { status: 400 }
      );
    }

    const styles = task === "explain" ? aiConfig.explainStyles : aiConfig.improveStyles;
    const defaultId =
      task === "explain"
        ? aiConfig.defaultExplainStyleId
        : aiConfig.defaultImproveStyleId;
    const targetStyle =
      styles.find((s) => s.id === body.styleId && s.enabled) ||
      styles.find((s) => s.id === defaultId && s.enabled) ||
      styles.find((s) => s.enabled) ||
      styles[0];

    const userMessage =
      task === "explain" && body.context
        ? `Book: ${body.context}\n\nPassage:\n"${text}"`
        : text;

    const outcome = await callLlm(llm, targetStyle.systemPrompt, userMessage);
    if (outcome.error) {
      return NextResponse.json(
        { error: outcome.error },
        { status: outcome.status || 500 }
      );
    }

    return NextResponse.json({
      result: outcome.text || "",
      styleName: targetStyle.name,
    });
  } catch (error) {
    console.error("POST /api/ai/complete error:", error);
    return NextResponse.json(
      { error: "Failed to reach AI provider. Check your Base URL, Model, and API Key in Settings." },
      { status: 500 }
    );
  }
}
