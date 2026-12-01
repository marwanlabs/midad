export type DictationProviderType =
  | "groq"
  | "openai"
  | "deepgram"
  | "openai-compatible";

export type LlmProviderType = "openai-compatible" | "anthropic" | "ollama";

export interface DictationConfig {
  provider: DictationProviderType;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface LlmConfig {
  provider: LlmProviderType;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface AiStyleDef {
  id: string;
  name: string;
  systemPrompt: string;
  defaultSystemPrompt?: string;
  isPredefined: boolean;
  enabled: boolean;
}

export interface AiConfig {
  dictation: DictationConfig;
  improveLlm: LlmConfig;
  useSeparateExplainLlm: boolean;
  explainLlm: LlmConfig;
  improveStyles: AiStyleDef[];
  defaultImproveStyleId: string;
  explainStyles: AiStyleDef[];
  defaultExplainStyleId: string;
}

export const DICTATION_PRESETS: Record<
  DictationProviderType,
  { label: string; baseUrl: string; model: string; placeholderUrl: string }
> = {
  groq: {
    label: "Groq (Whisper Turbo)",
    baseUrl: "https://api.groq.com/openai/v1",
    model: "whisper-large-v3-turbo",
    placeholderUrl: "https://api.groq.com/openai/v1",
  },
  openai: {
    label: "OpenAI (Whisper / Transcribe)",
    baseUrl: "https://api.openai.com/v1",
    model: "whisper-1",
    placeholderUrl: "https://api.openai.com/v1",
  },
  deepgram: {
    label: "Deepgram (Nova-2)",
    baseUrl: "https://api.deepgram.com/v1",
    model: "nova-2",
    placeholderUrl: "https://api.deepgram.com/v1",
  },
  "openai-compatible": {
    label: "Self-Hosted / OpenAI-Compatible",
    baseUrl: "http://localhost:8000/v1",
    model: "Systran/faster-whisper-small",
    placeholderUrl: "http://localhost:8000/v1",
  },
};

export const LLM_PRESETS: Record<
  LlmProviderType,
  { label: string; baseUrl: string; model: string; placeholderUrl: string }
> = {
  "openai-compatible": {
    label: "OpenAI-Compatible (OpenAI / Groq / OpenRouter / vLLM)",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    placeholderUrl: "https://api.openai.com/v1",
  },
  anthropic: {
    label: "Anthropic (Claude)",
    baseUrl: "https://api.anthropic.com/v1",
    model: "claude-3-5-haiku-latest",
    placeholderUrl: "https://api.anthropic.com/v1",
  },
  ollama: {
    label: "Ollama (Self-Hosted)",
    baseUrl: "http://localhost:11434",
    model: "llama3.2",
    placeholderUrl: "http://localhost:11434",
  },
};

export const DEFAULT_IMPROVE_STYLES: AiStyleDef[] = [
  {
    id: "improve-clear",
    name: "Clear & Concise",
    systemPrompt:
      "Improve the clarity, grammar, and flow of the user's reading note while keeping its exact meaning and original language. Return only the improved note text with no preamble.",
    defaultSystemPrompt:
      "Improve the clarity, grammar, and flow of the user's reading note while keeping its exact meaning and original language. Return only the improved note text with no preamble.",
    isPredefined: true,
    enabled: true,
  },
  {
    id: "improve-academic",
    name: "Academic & Structured",
    systemPrompt:
      "Rewrite the user's reading note in a polished, analytical, well-structured style suitable for study notes. Preserve the original language and meaning. Return only the improved note text.",
    defaultSystemPrompt:
      "Rewrite the user's reading note in a polished, analytical, well-structured style suitable for study notes. Preserve the original language and meaning. Return only the improved note text.",
    isPredefined: true,
    enabled: true,
  },
  {
    id: "improve-grammar",
    name: "Grammar & Spelling Only",
    systemPrompt:
      "Fix only spelling, punctuation, and grammar mistakes in the user's note without changing their voice, tone, or phrasing. Preserve the original language. Return only the corrected text.",
    defaultSystemPrompt:
      "Fix only spelling, punctuation, and grammar mistakes in the user's note without changing their voice, tone, or phrasing. Preserve the original language. Return only the corrected text.",
    isPredefined: true,
    enabled: true,
  },
];

export const DEFAULT_EXPLAIN_STYLES: AiStyleDef[] = [
  {
    id: "explain-simple",
    name: "Simple & Clear",
    systemPrompt:
      "Explain the selected book passage in simple, clear, everyday language with a brief example if helpful. Match the language of the passage (e.g., Arabic for Arabic text, English for English text).",
    defaultSystemPrompt:
      "Explain the selected book passage in simple, clear, everyday language with a brief example if helpful. Match the language of the passage (e.g., Arabic for Arabic text, English for English text).",
    isPredefined: true,
    enabled: true,
  },
  {
    id: "explain-deep",
    name: "Deep & Analytical",
    systemPrompt:
      "Provide a deep analytical explanation of the selected book passage, covering nuance, key concepts, historical or literary context, and core takeaways. Match the language of the passage.",
    defaultSystemPrompt:
      "Provide a deep analytical explanation of the selected book passage, covering nuance, key concepts, historical or literary context, and core takeaways. Match the language of the passage.",
    isPredefined: true,
    enabled: true,
  },
  {
    id: "explain-summary",
    name: "Quick Bullet Summary",
    systemPrompt:
      "Summarize the core meaning of the selected book passage in 2 to 3 concise bullet points. Match the language of the passage.",
    defaultSystemPrompt:
      "Summarize the core meaning of the selected book passage in 2 to 3 concise bullet points. Match the language of the passage.",
    isPredefined: true,
    enabled: true,
  },
];

export const DEFAULT_AI_CONFIG: AiConfig = {
  dictation: {
    provider: "groq",
    baseUrl: DICTATION_PRESETS.groq.baseUrl,
    apiKey: "",
    model: DICTATION_PRESETS.groq.model,
  },
  improveLlm: {
    provider: "openai-compatible",
    baseUrl: LLM_PRESETS["openai-compatible"].baseUrl,
    apiKey: "",
    model: LLM_PRESETS["openai-compatible"].model,
  },
  useSeparateExplainLlm: false,
  explainLlm: {
    provider: "openai-compatible",
    baseUrl: LLM_PRESETS["openai-compatible"].baseUrl,
    apiKey: "",
    model: LLM_PRESETS["openai-compatible"].model,
  },
  improveStyles: DEFAULT_IMPROVE_STYLES,
  defaultImproveStyleId: DEFAULT_IMPROVE_STYLES[0].id,
  explainStyles: DEFAULT_EXPLAIN_STYLES,
  defaultExplainStyleId: DEFAULT_EXPLAIN_STYLES[0].id,
};

function sanitizeStyles(raw: unknown, defaults: AiStyleDef[]): AiStyleDef[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return defaults.map((d) => ({ ...d }));
  }
  const byId = new Map<string, AiStyleDef>();
  for (const d of defaults) {
    byId.set(d.id, { ...d });
  }
  const result: AiStyleDef[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === "string" ? obj.id.trim().slice(0, 60) : "";
    const name = typeof obj.name === "string" ? obj.name.trim().slice(0, 60) : "";
    const systemPrompt =
      typeof obj.systemPrompt === "string" ? obj.systemPrompt.trim() : "";
    if (!id || !name || !systemPrompt || seen.has(id)) continue;
    seen.add(id);
    const predefined = byId.get(id);
    result.push({
      id,
      name,
      systemPrompt,
      defaultSystemPrompt: predefined?.defaultSystemPrompt,
      isPredefined: Boolean(predefined),
      enabled: typeof obj.enabled === "boolean" ? obj.enabled : true,
    });
  }
  // Ensure any missing predefined styles are appended
  for (const d of defaults) {
    if (!seen.has(d.id)) {
      result.push({ ...d });
    }
  }
  return result;
}

export function sanitizeAiConfig(raw: unknown): AiConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_AI_CONFIG;
  const obj = raw as Record<string, unknown>;

  const dictRaw = (obj.dictation || {}) as Record<string, unknown>;
  const dictProvider: DictationProviderType =
    dictRaw.provider === "openai" ||
    dictRaw.provider === "deepgram" ||
    dictRaw.provider === "openai-compatible"
      ? dictRaw.provider
      : "groq";

  const sanitizeLlm = (val: unknown): LlmConfig => {
    const r = (val && typeof val === "object" ? val : {}) as Record<string, unknown>;
    const provider: LlmProviderType =
      r.provider === "anthropic" || r.provider === "ollama"
        ? r.provider
        : "openai-compatible";
    const preset = LLM_PRESETS[provider];
    return {
      provider,
      baseUrl:
        typeof r.baseUrl === "string" && r.baseUrl.trim()
          ? r.baseUrl.trim()
          : preset.baseUrl,
      apiKey: typeof r.apiKey === "string" ? r.apiKey.trim() : "",
      model:
        typeof r.model === "string" && r.model.trim()
          ? r.model.trim()
          : preset.model,
    };
  };

  const improveStyles = sanitizeStyles(obj.improveStyles, DEFAULT_IMPROVE_STYLES);
  const explainStyles = sanitizeStyles(obj.explainStyles, DEFAULT_EXPLAIN_STYLES);

  const enabledImprove = improveStyles.filter((s) => s.enabled);
  const enabledExplain = explainStyles.filter((s) => s.enabled);

  const defaultImproveStyleId =
    typeof obj.defaultImproveStyleId === "string" &&
    enabledImprove.some((s) => s.id === obj.defaultImproveStyleId)
      ? obj.defaultImproveStyleId
      : enabledImprove[0]?.id || improveStyles[0].id;

  const defaultExplainStyleId =
    typeof obj.defaultExplainStyleId === "string" &&
    enabledExplain.some((s) => s.id === obj.defaultExplainStyleId)
      ? obj.defaultExplainStyleId
      : enabledExplain[0]?.id || explainStyles[0].id;

  return {
    dictation: {
      provider: dictProvider,
      baseUrl:
        typeof dictRaw.baseUrl === "string" && dictRaw.baseUrl.trim()
          ? dictRaw.baseUrl.trim()
          : DICTATION_PRESETS[dictProvider].baseUrl,
      apiKey: typeof dictRaw.apiKey === "string" ? dictRaw.apiKey.trim() : "",
      model:
        typeof dictRaw.model === "string" && dictRaw.model.trim()
          ? dictRaw.model.trim()
          : DICTATION_PRESETS[dictProvider].model,
    },
    improveLlm: sanitizeLlm(obj.improveLlm),
    useSeparateExplainLlm: Boolean(obj.useSeparateExplainLlm),
    explainLlm: sanitizeLlm(obj.explainLlm),
    improveStyles,
    defaultImproveStyleId,
    explainStyles,
    defaultExplainStyleId,
  };
}
