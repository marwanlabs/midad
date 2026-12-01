"use client";

import { useEffect, useState } from "react";
import { Check, PenTool, Type } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HandwritingCanvas } from "@/components/reader/handwriting-canvas";
import type { NoteMode } from "@/lib/reader-config";

interface NoteEditorDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  highlightedText: string;
  initialText: string | null;
  initialHandwriting: string | null;
  defaultMode: NoteMode;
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
  isDark = false,
  onSave,
}: NoteEditorDrawerProps) {
  const [mode, setMode] = useState<NoteMode>(defaultMode);
  const [text, setText] = useState(initialText || "");
  const [handwriting, setHandwriting] = useState<string | null>(initialHandwriting);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setMode(defaultMode);
      setText(initialText || "");
      setHandwriting(initialHandwriting || null);
    }
  }, [open, defaultMode, initialText, initialHandwriting]);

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
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Write your note here..."
              dir="auto"
              rows={5}
              className="w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm leading-relaxed focus:ring-2 focus:ring-primary/30 focus:outline-none"
            />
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
