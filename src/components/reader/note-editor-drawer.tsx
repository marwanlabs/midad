"use client";

import { useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  Loader2,
  Mic,
  PenTool,
  Square,
  Type,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import type { NoteMode } from "@/lib/reader-config";

interface NoteEditorDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  highlightedText: string;
  initialText: string | null;
  initialHandwriting: string | null;
  defaultMode: NoteMode;
  aiConfig: AiConfig;
  isDark?: boolean;
  onSave: (payload: {
    noteContent: string | null;
    handwrittenData: string | null;
    noteMode: NoteMode;
  }) => Promise<void> | void;
}

export function NoteEditorDrawer({
  open,
  onOpenChange,
  highlightedText,
  initialText,
  initialHandwriting,
  defaultMode,
  aiConfig,
  isDark = false,
  onSave,
}: NoteEditorDrawerProps) {
  const [mode, setMode] = useState<NoteMode>(defaultMode);
  const [text, setText] = useState(initialText || "");
  const [handwriting, setHandwriting] = useState<string | null>(initialHandwriting);
  const [saving, setSaving] = useState(false);
  const [improving, setImproving] = useState(false);

  const enabledImproveStyles = aiConfig.improveStyles.filter((s) => s.enabled);

  const dictation = useVoiceDictation((transcript) => {
    setText((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
  });

  useEffect(() => {
    if (open) {
      setMode(defaultMode);
      setText(initialText || "");
      setHandwriting(initialHandwriting || null);
    } else {
      dictation.stop();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultMode, initialText, initialHandwriting]);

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
      });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Edit Highlight Note</DrawerTitle>
          <DrawerDescription className="line-clamp-2" dir="auto">
            &ldquo;{highlightedText}&rdquo;
          </DrawerDescription>
        </DrawerHeader>

        <div className="space-y-3 px-4 pb-8">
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
                rows={5}
                className="w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm leading-relaxed focus:ring-2 focus:ring-primary/30 focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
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
            </div>
          ) : (
            <HandwritingCanvas
              value={handwriting}
              onChange={setHandwriting}
              isDark={isDark}
            />
          )}

          <div className="flex items-center justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button size="sm" onClick={handleSave} disabled={saving}>
              <Check className="h-4 w-4" />
              {saving ? "Saving..." : "Save Note"}
            </Button>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
