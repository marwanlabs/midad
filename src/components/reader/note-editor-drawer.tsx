"use client";

import { useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  Image as ImageIcon,
  Loader2,
  Mic,
  PenTool,
  Square,
  Type,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DeleteSwallowButton } from "@/components/ui/delete-swallow-button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HandwritingCanvas } from "@/components/reader/handwriting-canvas";
import { useVoiceDictation } from "@/components/reader/use-voice-dictation";
import type { AiConfig } from "@/lib/ai-config";
import type { NoteMode, ResolvedHighlightColor } from "@/lib/reader-config";

interface NoteEditorDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  highlightedText: string;
  initialText: string | null;
  initialHandwriting: string | null;
  initialColorCode: string | null;
  colors: ResolvedHighlightColor[];
  defaultMode: NoteMode;
  aiConfig: AiConfig;
  isDark?: boolean;
  onSave: (payload: {
    noteContent: string | null;
    handwrittenData: string | null;
    noteMode: NoteMode;
    colorCode: string;
  }) => Promise<void> | void;
  onDelete?: () => Promise<void> | void;
  onExportQuote?: (hex: string) => void;
}

export function NoteEditorDrawer({
  open,
  onOpenChange,
  highlightedText,
  initialText,
  initialHandwriting,
  initialColorCode,
  colors,
  defaultMode,
  aiConfig,
  isDark = false,
  onSave,
  onDelete,
  onExportQuote,
}: NoteEditorDrawerProps) {
  const [mode, setMode] = useState<NoteMode>(defaultMode);
  const [text, setText] = useState(initialText || "");
  const [handwriting, setHandwriting] = useState<string | null>(initialHandwriting);
  const [colorCode, setColorCode] = useState<string>(initialColorCode || "yellow");
  const [saving, setSaving] = useState(false);
  const [improving, setImproving] = useState(false);

  const enabledImproveStyles = aiConfig.improveStyles.filter((s) => s.enabled);
  const activeColor = colors.find((c) => c.id === colorCode) || colors[0];

  const dictation = useVoiceDictation((transcript) => {
    setText((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
  });

  useEffect(() => {
    if (open) {
      setMode(defaultMode);
      setText(initialText || "");
      setHandwriting(initialHandwriting || null);
      setColorCode(initialColorCode || "yellow");
    } else {
      dictation.stop();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultMode, initialText, initialHandwriting, initialColorCode]);

  async function handleImprove(styleId?: string) {
    if (!text.trim()) {
      toast.error("Write or dictate a note first");
      return;
    }
    setImproving(true);
    try {
      const res = await fetch("/api/ai/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: "improve",
          text,
          styleId: styleId || aiConfig.defaultImproveStyleId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Failed to improve note");
        return;
      }
      if (data.result) {
        setText(data.result);
        toast.success(`Improved (${data.styleName || "AI"})`);
      }
    } catch {
      toast.error("Could not reach AI provider");
    } finally {
      setImproving(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    try {
      await onSave({
        noteContent: text.trim() || null,
        handwrittenData: handwriting,
        noteMode: mode,
        colorCode,
      });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="flex max-h-[88dvh] flex-col">
        <DrawerHeader className="shrink-0">
          <DrawerTitle>Highlight &amp; Note</DrawerTitle>
          <DrawerDescription className="line-clamp-2" dir="auto">
            &ldquo;{highlightedText}&rdquo;
          </DrawerDescription>
        </DrawerHeader>

        <div
          data-vaul-no-drag
          className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 pb-8"
        >
          {/* Change Highlight Color */}
          {colors.length > 0 && (
            <div className="space-y-2 rounded-xl border bg-muted/30 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Highlight Color
                </span>
                <div className="flex flex-wrap gap-2">
                  {colors.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      title={`${c.name} — ${c.meaning}`}
                      onClick={() => setColorCode(c.id)}
                      className={`h-6 w-6 cursor-pointer rounded-full border-2 transition-transform ${
                        colorCode === c.id
                          ? "scale-110 border-foreground"
                          : "border-transparent"
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              </div>
              {activeColor && (
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span className="font-medium text-foreground">{activeColor.name}</span>
                  <span className="truncate" dir="auto">
                    {activeColor.meaning}
                  </span>
                </div>
              )}
            </div>
          )}

          <Tabs value={mode} onValueChange={(v) => setMode(v as NoteMode)}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="text" className="gap-1.5">
                <Type className="h-3.5 w-3.5" />
                Text Note {text.trim() ? "•" : ""}
              </TabsTrigger>
              <TabsTrigger value="handwritten" className="gap-1.5">
                <PenTool className="h-3.5 w-3.5" />
                Handwritten {handwriting ? "•" : ""}
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {mode === "text" ? (
            <div className="space-y-2">
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Write or dictate your note here..."
                dir="auto"
                rows={4}
                className="w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm leading-relaxed focus:ring-2 focus:ring-primary/30 focus:outline-none"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={dictation.isRecording ? "destructive" : "outline"}
                  onClick={dictation.toggle}
                  disabled={dictation.isTranscribing}
                  title="Voice dictation (BYOK)"
                >
                  {dictation.isTranscribing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : dictation.isRecording ? (
                    <Square className="h-3.5 w-3.5 fill-current" />
                  ) : (
                    <Mic className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {dictation.isTranscribing
                      ? "Transcribing..."
                      : dictation.isRecording
                        ? "Stop"
                        : "Dictate"}
                  </span>
                </Button>

                <div className="inline-flex items-center">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="rounded-e-none"
                    disabled={improving || !text.trim()}
                    onClick={() => handleImprove()}
                    title="Improve writing with default AI style"
                  >
                    {improving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="h-3.5 w-3.5" />
                    )}
                    <span>Improve</span>
                  </Button>
                  {enabledImproveStyles.length > 1 && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="rounded-s-none border-s-0 px-1.5"
                          disabled={improving || !text.trim()}
                          aria-label="Choose improve writing style"
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start">
                        {enabledImproveStyles.map((s) => (
                          <DropdownMenuItem
                            key={s.id}
                            onClick={() => handleImprove(s.id)}
                          >
                            {s.name}
                            {s.id === aiConfig.defaultImproveStyleId ? " (Default)" : ""}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <HandwritingCanvas
              value={handwriting}
              onChange={setHandwriting}
              isDark={isDark}
            />
          )}

          {/* Footer Actions: Delete, Quote PNG, Cancel, Save */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1.5">
              {onDelete && (
                <DeleteSwallowButton
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onDelete={async () => {
                    await onDelete();
                    onOpenChange(false);
                  }}
                >
                  Delete
                </DeleteSwallowButton>
              )}
              {onExportQuote && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onExportQuote(activeColor?.hex || "#FDE047");
                    onOpenChange(false);
                  }}
                >
                  <ImageIcon className="h-4 w-4" />
                  Quote PNG
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button size="sm" onClick={handleSave} disabled={saving}>
                <Check className="h-4 w-4" />
                {saving ? "Saving..." : "Save"}
              </Button>
            </div>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
