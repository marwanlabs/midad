"use client";

import { useState } from "react";
import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  Loader2,
  Mic,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { DeleteSwallowButton } from "@/components/ui/delete-swallow-button";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DICTATION_PRESETS,
  LLM_PRESETS,
  type AiConfig,
  type AiStyleDef,
  type DictationProviderType,
  type LlmConfig,
  type LlmProviderType,
} from "@/lib/ai-config";

interface AiSettingsSectionProps {
  aiConfig: AiConfig;
  onChange: (next: AiConfig) => void;
}

interface TestResult {
  ok: boolean;
  message: string;
}

function TestStatusPill({ result }: { result: TestResult | null }) {
  if (!result) return null;
  return (
    <div
      className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${
        result.ok
          ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          : "border-destructive/35 bg-destructive/10 text-destructive"
      }`}
    >
      {result.ok ? (
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
      ) : (
        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
      )}
      <span className="break-words">{result.message}</span>
    </div>
  );
}

function LlmConfigFields({
  label,
  config,
  onChange,
}: {
  label: string;
  config: LlmConfig;
  onChange: (next: LlmConfig) => void;
}) {
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [fetchingModels, setFetchingModels] = useState(false);
  const [detectedModels, setDetectedModels] = useState<string[]>([]);

  async function handleFetchModels() {
    setFetchingModels(true);
    try {
      const res = await fetch("/api/ai/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "llm",
          provider: config.provider,
          baseUrl: config.baseUrl,
          apiKey: config.apiKey,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!data.ok || !Array.isArray(data.models) || data.models.length === 0) {
        toast.error(data.error || "No models returned by provider");
        return;
      }
      setDetectedModels(data.models);
      toast.success(`Found ${data.models.length} model(s)`);
    } catch {
      toast.error("Failed to fetch models");
    } finally {
      setFetchingModels(false);
    }
  }

  async function handleTest() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/ai/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "llm",
          provider: config.provider,
          baseUrl: config.baseUrl,
          apiKey: config.apiKey,
          model: config.model,
        }),
      });
      const data = await res.json().catch(() => ({}));
      setTestResult({
        ok: Boolean(data.ok),
        message: data.ok ? data.message || "Connected!" : data.error || "Test failed",
      });
    } catch {
      setTestResult({ ok: false, message: "Network error while testing" });
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="space-y-2.5 rounded-xl border bg-background/60 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold">{label}</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 px-2.5 text-xs"
          onClick={handleTest}
          disabled={testing}
        >
          {testing ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
          {testing ? "Testing..." : "Test"}
        </Button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1">
          <label className="text-[11px] text-muted-foreground">Provider</label>
          <select
            value={config.provider}
            onChange={(e) => {
              const p = e.target.value as LlmProviderType;
              const preset = LLM_PRESETS[p];
              onChange({
                ...config,
                provider: p,
                baseUrl: preset.baseUrl,
                model: preset.model,
              });
            }}
            className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
          >
            {(Object.keys(LLM_PRESETS) as LlmProviderType[]).map((key) => (
              <option key={key} value={key}>
                {LLM_PRESETS[key].label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-[11px] text-muted-foreground">Model</label>
            <button
              type="button"
              onClick={handleFetchModels}
              disabled={fetchingModels}
              className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-primary hover:underline disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3 w-3 ${fetchingModels ? "animate-spin" : ""}`}
              />
              {fetchingModels ? "Loading..." : "Fetch models"}
            </button>
          </div>
          {detectedModels.length > 0 ? (
            <select
              value={detectedModels.includes(config.model) ? config.model : ""}
              onChange={(e) => {
                if (e.target.value) onChange({ ...config, model: e.target.value });
              }}
              className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
            >
              {!detectedModels.includes(config.model) && (
                <option value="">{config.model || "Select a model..."}</option>
              )}
              {detectedModels.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          ) : (
            <Input
              value={config.model}
              onChange={(e) => onChange({ ...config, model: e.target.value })}
              placeholder={LLM_PRESETS[config.provider].model}
              className="h-9 text-xs"
            />
          )}
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1">
          <label className="text-[11px] text-muted-foreground">Base URL</label>
          <Input
            value={config.baseUrl}
            onChange={(e) => onChange({ ...config, baseUrl: e.target.value })}
            placeholder={LLM_PRESETS[config.provider].placeholderUrl}
            className="h-9 font-mono text-xs"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[11px] text-muted-foreground">
            API Key {config.provider === "ollama" ? "(optional)" : ""}
          </label>
          <Input
            type="password"
            value={config.apiKey}
            onChange={(e) => onChange({ ...config, apiKey: e.target.value })}
            placeholder={config.provider === "ollama" ? "Not required for local Ollama" : "sk-..."}
            className="h-9 font-mono text-xs"
          />
        </div>
      </div>
      <TestStatusPill result={testResult} />
    </div>
  );
}

function StylesManager({
  styles,
  defaultStyleId,
  onChange,
}: {
  styles: AiStyleDef[];
  defaultStyleId: string;
  onChange: (nextStyles: AiStyleDef[], nextDefaultId: string) => void;
}) {
  const [newName, setNewName] = useState("");
  const [newPrompt, setNewPrompt] = useState("");

  function updateStyle(id: string, patch: Partial<AiStyleDef>) {
    const next = styles.map((s) => (s.id === id ? { ...s, ...patch } : s));
    const enabled = next.filter((s) => s.enabled);
    if (enabled.length === 0) {
      toast.error("At least one style must remain enabled");
      return;
    }
    const nextDefault = enabled.some((s) => s.id === defaultStyleId)
      ? defaultStyleId
      : enabled[0].id;
    onChange(next, nextDefault);
  }

  function handleAddStyle() {
    const name = newName.trim();
    const systemPrompt = newPrompt.trim();
    if (!name || !systemPrompt) {
      toast.error("Enter both a style name and system prompt");
      return;
    }
    const created: AiStyleDef = {
      id: `custom-style-${Date.now().toString(36)}`,
      name,
      systemPrompt,
      isPredefined: false,
      enabled: true,
    };
    onChange([...styles, created], defaultStyleId);
    setNewName("");
    setNewPrompt("");
    toast.success(`Added style "${name}"`);
  }

  function handleDeleteStyle(id: string) {
    const next = styles.filter((s) => s.id !== id);
    const enabled = next.filter((s) => s.enabled);
    const nextDefault = enabled.some((s) => s.id === defaultStyleId)
      ? defaultStyleId
      : enabled[0]?.id || next[0]?.id || "";
    onChange(next, nextDefault);
    toast.success("Custom style removed");
  }

  return (
    <div className="space-y-3 pt-2">
      {styles.map((style) => {
        const isDefault = defaultStyleId === style.id;
        const isModified =
          style.isPredefined &&
          style.defaultSystemPrompt &&
          style.systemPrompt.trim() !== style.defaultSystemPrompt.trim();

        return (
          <div
            key={style.id}
            data-swallow-target
            className={`space-y-2 rounded-xl border p-3 transition-opacity ${
              style.enabled ? "bg-background/60" : "bg-muted/30 opacity-65"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!style.enabled}
                  onClick={() => onChange(styles, style.id)}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    isDefault
                      ? "border-primary bg-primary text-primary-foreground"
                      : "hover:bg-accent disabled:cursor-not-allowed"
                  }`}
                >
                  {isDefault && <Check className="h-3 w-3" />}
                  {isDefault ? "Default" : "Set Default"}
                </button>
                <span className="text-sm font-medium">{style.name}</span>
                {style.isPredefined ? (
                  <Badge variant="secondary" className="text-[10px]">
                    Predefined
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px]">
                    Custom
                  </Badge>
                )}
              </div>

              <div className="flex items-center gap-2">
                {isModified && style.defaultSystemPrompt && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-[11px]"
                    onClick={() =>
                      updateStyle(style.id, {
                        systemPrompt: style.defaultSystemPrompt,
                      })
                    }
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </Button>
                )}
                <Switch
                  checked={style.enabled}
                  onCheckedChange={(checked) =>
                    updateStyle(style.id, { enabled: checked })
                  }
                />
                {!style.isPredefined && (
                  <DeleteSwallowButton
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    iconClassName="h-3.5 w-3.5"
                    onDelete={() => handleDeleteStyle(style.id)}
                  />
                )}
              </div>
            </div>

            <textarea
              value={style.systemPrompt}
              onChange={(e) =>
                updateStyle(style.id, { systemPrompt: e.target.value })
              }
              rows={2}
              dir="auto"
              className="w-full rounded-lg border border-input bg-background px-2.5 py-2 text-xs leading-relaxed"
            />
          </div>
        );
      })}

      {/* Add Custom Style */}
      <div className="space-y-2 rounded-xl border border-dashed p-3">
        <p className="text-xs font-medium text-muted-foreground">
          Add Custom Style
        </p>
        <Input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Style name (e.g. Flashcard Q&A, Poetic, ELI5...)"
          className="h-8 text-xs"
          dir="auto"
        />
        <textarea
          value={newPrompt}
          onChange={(e) => setNewPrompt(e.target.value)}
          placeholder="System prompt instructions for this style..."
          rows={2}
          dir="auto"
          className="w-full rounded-lg border border-input bg-background px-2.5 py-2 text-xs"
        />
        <Button type="button" size="sm" variant="outline" onClick={handleAddStyle}>
          <Plus className="h-3.5 w-3.5" />
          Add Style
        </Button>
      </div>
    </div>
  );
}

export function AiSettingsSection({
  aiConfig,
  onChange,
}: AiSettingsSectionProps) {
  const [testingDict, setTestingDict] = useState(false);
  const [dictTestResult, setDictTestResult] = useState<TestResult | null>(null);
  const [fetchingDictModels, setFetchingDictModels] = useState(false);
  const [detectedDictModels, setDetectedDictModels] = useState<string[]>([]);

  async function handleFetchDictModels() {
    setFetchingDictModels(true);
    try {
      const res = await fetch("/api/ai/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "dictation",
          provider: aiConfig.dictation.provider,
          baseUrl: aiConfig.dictation.baseUrl,
          apiKey: aiConfig.dictation.apiKey,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!data.ok || !Array.isArray(data.models) || data.models.length === 0) {
        toast.error(data.error || "No models returned by provider");
        return;
      }
      setDetectedDictModels(data.models);
      toast.success(`Found ${data.models.length} model(s)`);
    } catch {
      toast.error("Failed to fetch models");
    } finally {
      setFetchingDictModels(false);
    }
  }

  async function handleTestDictation() {
    setTestingDict(true);
    setDictTestResult(null);
    try {
      const res = await fetch("/api/ai/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "dictation",
          provider: aiConfig.dictation.provider,
          baseUrl: aiConfig.dictation.baseUrl,
          apiKey: aiConfig.dictation.apiKey,
          model: aiConfig.dictation.model,
        }),
      });
      const data = await res.json().catch(() => ({}));
      setDictTestResult({
        ok: Boolean(data.ok),
        message: data.ok ? data.message || "Connected!" : data.error || "Test failed",
      });
    } catch {
      setDictTestResult({ ok: false, message: "Network error while testing" });
    } finally {
      setTestingDict(false);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-xs">
      <div>
        <div className="flex items-center gap-2 font-semibold">
          <Bot className="h-4 w-4 text-primary" />
          <h2>AI Assistant &amp; Voice Dictation (BYOK)</h2>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Bring your own API key or self-hosted endpoint (Groq, OpenAI, Anthropic, Deepgram, Ollama, vLLM) for note dictation, improving writing, and explaining book passages.
        </p>
      </div>

      {/* Voice Dictation Provider */}
      <div className="space-y-2.5 rounded-xl border bg-background/60 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Mic className="h-3.5 w-3.5 text-primary" />
            <span>Voice Dictation Provider</span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-2.5 text-xs"
            onClick={handleTestDictation}
            disabled={testingDict}
          >
            {testingDict ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
            {testingDict ? "Testing..." : "Test"}
          </Button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-[11px] text-muted-foreground">Provider</label>
            <select
              value={aiConfig.dictation.provider}
              onChange={(e) => {
                const p = e.target.value as DictationProviderType;
                const preset = DICTATION_PRESETS[p];
                onChange({
                  ...aiConfig,
                  dictation: {
                    ...aiConfig.dictation,
                    provider: p,
                    baseUrl: preset.baseUrl,
                    model: preset.model,
                  },
                });
              }}
              className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
            >
              {(Object.keys(DICTATION_PRESETS) as DictationProviderType[]).map(
                (key) => (
                  <option key={key} value={key}>
                    {DICTATION_PRESETS[key].label}
                  </option>
                )
              )}
            </select>
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-[11px] text-muted-foreground">Model</label>
              <button
                type="button"
                onClick={handleFetchDictModels}
                disabled={fetchingDictModels}
                className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-primary hover:underline disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${fetchingDictModels ? "animate-spin" : ""}`}
                />
                {fetchingDictModels ? "Loading..." : "Fetch models"}
              </button>
            </div>
            {detectedDictModels.length > 0 ? (
              <select
                value={
                  detectedDictModels.includes(aiConfig.dictation.model)
                    ? aiConfig.dictation.model
                    : ""
                }
                onChange={(e) => {
                  if (e.target.value) {
                    onChange({
                      ...aiConfig,
                      dictation: { ...aiConfig.dictation, model: e.target.value },
                    });
                  }
                }}
                className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
              >
                {!detectedDictModels.includes(aiConfig.dictation.model) && (
                  <option value="">
                    {aiConfig.dictation.model || "Select a model..."}
                  </option>
                )}
                {detectedDictModels.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            ) : (
              <Input
                value={aiConfig.dictation.model}
                onChange={(e) =>
                  onChange({
                    ...aiConfig,
                    dictation: { ...aiConfig.dictation, model: e.target.value },
                  })
                }
                className="h-9 text-xs"
              />
            )}
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-[11px] text-muted-foreground">Base URL</label>
            <Input
              value={aiConfig.dictation.baseUrl}
              onChange={(e) =>
                onChange({
                  ...aiConfig,
                  dictation: { ...aiConfig.dictation, baseUrl: e.target.value },
                })
              }
              className="h-9 font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-muted-foreground">API Key</label>
            <Input
              type="password"
              value={aiConfig.dictation.apiKey}
              onChange={(e) =>
                onChange({
                  ...aiConfig,
                  dictation: { ...aiConfig.dictation, apiKey: e.target.value },
                })
              }
              placeholder="gsk_... / sk-..."
              className="h-9 font-mono text-xs"
            />
          </div>
        </div>
        <TestStatusPill result={dictTestResult} />
      </div>

      {/* LLM Provider(s) for Improve Writing & Explain */}
      <LlmConfigFields
        label={
          aiConfig.useSeparateExplainLlm
            ? "Improve Writing LLM Provider"
            : "Improve Writing & Explain LLM Provider (Shared)"
        }
        config={aiConfig.improveLlm}
        onChange={(next) => onChange({ ...aiConfig, improveLlm: next })}
      />

      <div className="flex items-center justify-between gap-3 rounded-xl border bg-background/60 px-3.5 py-2.5">
        <span className="text-xs font-medium">
          Use a separate provider / API key for &ldquo;Explain with AI&rdquo;
        </span>
        <Switch
          checked={aiConfig.useSeparateExplainLlm}
          onCheckedChange={(checked) =>
            onChange({ ...aiConfig, useSeparateExplainLlm: checked })
          }
        />
      </div>

      {aiConfig.useSeparateExplainLlm && (
        <LlmConfigFields
          label="Explain with AI LLM Provider"
          config={aiConfig.explainLlm}
          onChange={(next) => onChange({ ...aiConfig, explainLlm: next })}
        />
      )}

      <Separator />

      {/* Styles & System Prompts */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          <span>Styles &amp; System Prompts</span>
        </div>
        <Tabs defaultValue="improve">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="improve">Improve Writing Styles</TabsTrigger>
            <TabsTrigger value="explain">Explanation Styles</TabsTrigger>
          </TabsList>
          <TabsContent value="improve">
            <StylesManager
              styles={aiConfig.improveStyles}
              defaultStyleId={aiConfig.defaultImproveStyleId}
              onChange={(nextStyles, nextDefaultId) =>
                onChange({
                  ...aiConfig,
                  improveStyles: nextStyles,
                  defaultImproveStyleId: nextDefaultId,
                })
              }
            />
          </TabsContent>
          <TabsContent value="explain">
            <StylesManager
              styles={aiConfig.explainStyles}
              defaultStyleId={aiConfig.defaultExplainStyleId}
              onChange={(nextStyles, nextDefaultId) =>
                onChange({
                  ...aiConfig,
                  explainStyles: nextStyles,
                  defaultExplainStyleId: nextDefaultId,
                })
              }
            />
          </TabsContent>
        </Tabs>
      </div>
    </section>
  );
}
