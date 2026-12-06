"use client";

import { useState } from "react";
import { Check, Pencil, Plus, RotateCcw, Sparkles, X } from "lucide-react";
import { DeleteSwallowButton } from "@/components/ui/delete-swallow-button";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  normalizeHex,
  type BookReaderSettings,
  type HighlightColorDef,
  type ResolvedHighlightColor,
  type UserReaderSettings,
} from "@/lib/reader-config";

interface ColorLegendTriggerProps {
  colors: ResolvedHighlightColor[];
  onClick: () => void;
}

export function ColorLegendTrigger({ colors, onClick }: ColorLegendTriggerProps) {
  const previewDots = colors.slice(0, 5);
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Highlight color meanings"
      title="Highlight Color Legend"
      className="group inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-amber-500/25 bg-gradient-to-r from-amber-500/10 via-rose-500/10 to-sky-500/10 px-2.5 text-xs font-medium shadow-xs backdrop-blur-sm transition-all hover:border-amber-500/50 hover:from-amber-500/15 hover:via-rose-500/15 hover:to-sky-500/15 active:scale-[0.98]"
    >
      <span className="flex items-center -space-x-1">
        {previewDots.map((c) => (
          <span
            key={c.id}
            className="h-3 w-3 rounded-full border border-background/80 shadow-xs transition-transform group-hover:scale-110"
            style={{ backgroundColor: c.hex }}
          />
        ))}
      </span>
      <span className="hidden sm:inline">Legend</span>
    </button>
  );
}

interface ColorLegendDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookTitle: string;
  resolvedColors: ResolvedHighlightColor[];
  globalSettings: UserReaderSettings;
  bookSettings: BookReaderSettings;
  onUpdateGlobalSettings: (next: UserReaderSettings) => void;
  onUpdateBookSettings: (next: BookReaderSettings) => void;
}

export function ColorLegendDrawer({
  open,
  onOpenChange,
  bookTitle,
  resolvedColors,
  globalSettings,
  bookSettings,
  onUpdateGlobalSettings,
  onUpdateBookSettings,
}: ColorLegendDrawerProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editMeaning, setEditMeaning] = useState("");
  const [editName, setEditName] = useState("");
  const [editHex, setEditHex] = useState("#FDE047");
  const [editScope, setEditScope] = useState<"book" | "global">("book");

  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newMeaning, setNewMeaning] = useState("");
  const [newHex, setNewHex] = useState("#A855F7");
  const [newScope, setNewScope] = useState<"book" | "global">("book");

  function startEdit(color: ResolvedHighlightColor) {
    setEditingId(color.id);
    setEditMeaning(color.meaning);
    setEditName(color.name);
    setEditHex(color.hex);
    setEditScope(color.source === "book-custom" ? "book" : "book");
  }

  function handleSaveEdit(color: ResolvedHighlightColor) {
    const meaning = editMeaning.trim();
    if (!meaning) {
      toast.error("Please enter a meaning for this color");
      return;
    }

    if (color.source === "book-custom") {
      const existing = bookSettings.highlightColorOverrides || {};
      const nextCustom = (existing.customColors || []).map((c) =>
        c.id === color.id
          ? {
              ...c,
              name: editName.trim() || c.name,
              hex: normalizeHex(editHex, c.hex),
              meaning,
            }
          : c
      );
      onUpdateBookSettings({
        ...bookSettings,
        highlightColorOverrides: { ...existing, customColors: nextCustom },
      });
      toast.success("Book color updated");
    } else if (editScope === "book") {
      const existing = bookSettings.highlightColorOverrides || {};
      const nextOverrides = { ...(existing.meaningOverrides || {}), [color.id]: meaning };
      onUpdateBookSettings({
        ...bookSettings,
        highlightColorOverrides: { ...existing, meaningOverrides: nextOverrides },
      });
      toast.success("Meaning overridden for this book");
    } else {
      const nextColors = globalSettings.highlightColors.map((c) =>
        c.id === color.id
          ? {
              ...c,
              meaning,
              name: c.isDefault ? c.name : editName.trim() || c.name,
              hex: c.isDefault ? c.hex : normalizeHex(editHex, c.hex),
            }
          : c
      );
      onUpdateGlobalSettings({ ...globalSettings, highlightColors: nextColors });
      // Remove redundant book override if present
      if (bookSettings.highlightColorOverrides?.meaningOverrides?.[color.id]) {
        const nextMap = { ...bookSettings.highlightColorOverrides.meaningOverrides };
        delete nextMap[color.id];
        onUpdateBookSettings({
          ...bookSettings,
          highlightColorOverrides: {
            ...bookSettings.highlightColorOverrides,
            meaningOverrides: nextMap,
          },
        });
      }
      toast.success("Global color meaning updated");
    }
    setEditingId(null);
  }

  function handleAddColor() {
    const name = newName.trim();
    const meaning = newMeaning.trim();
    const hex = normalizeHex(newHex, "#A855F7");
    if (!name || !meaning) {
      toast.error("Enter both a color name and meaning");
      return;
    }

    const custom: HighlightColorDef = {
      id: `custom-${Date.now().toString(36)}`,
      name,
      hex,
      meaning,
      isDefault: false,
    };

    if (newScope === "global") {
      onUpdateGlobalSettings({
        ...globalSettings,
        highlightColors: [...globalSettings.highlightColors, custom],
      });
      toast.success(`Added "${name}" globally`);
    } else {
      const existing = bookSettings.highlightColorOverrides || {};
      onUpdateBookSettings({
        ...bookSettings,
        highlightColorOverrides: {
          ...existing,
          customColors: [...(existing.customColors || []), custom],
        },
      });
      toast.success(`Added "${name}" to this book`);
    }

    setNewName("");
    setNewMeaning("");
    setNewHex("#A855F7");
    setAdding(false);
  }

  function handleDeleteCustomColor(color: ResolvedHighlightColor) {
    if (color.isDefault) return;
    if (color.source === "book-custom") {
      const existing = bookSettings.highlightColorOverrides || {};
      onUpdateBookSettings({
        ...bookSettings,
        highlightColorOverrides: {
          ...existing,
          customColors: (existing.customColors || []).filter((c) => c.id !== color.id),
        },
      });
      toast.success(`Removed "${color.name}" from this book`);
    } else {
      onUpdateGlobalSettings({
        ...globalSettings,
        highlightColors: globalSettings.highlightColors.filter((c) => c.id !== color.id),
      });
      toast.success(`Removed "${color.name}" globally`);
    }
  }

  function handleResetBookOverrides() {
    onUpdateBookSettings({
      ...bookSettings,
      highlightColorOverrides: null,
    });
    toast.success("Reset book colors to global defaults");
  }

  const hasBookOverrides = Boolean(
    bookSettings.highlightColorOverrides &&
      (Object.keys(bookSettings.highlightColorOverrides.meaningOverrides || {}).length > 0 ||
        (bookSettings.highlightColorOverrides.customColors || []).length > 0)
  );

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-500" />
              <DrawerTitle>Highlight Color Legend</DrawerTitle>
            </div>
            {hasBookOverrides && (
              <Button variant="ghost" size="sm" onClick={handleResetBookOverrides}>
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Book
              </Button>
            )}
          </div>
          <DrawerDescription className="truncate" dir="auto">
            Color meanings for &ldquo;{bookTitle}&rdquo; — edit per book or globally.
          </DrawerDescription>
        </DrawerHeader>

        <ScrollArea className="max-h-[68dvh] px-4 pb-8">
          <div className="space-y-2.5">
            {resolvedColors.map((color) => {
              const isEditing = editingId === color.id;
              return (
                <div
                  key={color.id}
                  data-swallow-target
                  className="rounded-xl border bg-card/70 p-3 transition-colors"
                >
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {!color.isDefault ? (
                            <input
                              type="color"
                              value={editHex}
                              onChange={(e) => setEditHex(e.target.value)}
                              className="h-7 w-7 cursor-pointer rounded-md border bg-transparent p-0.5"
                            />
                          ) : (
                            <span
                              className="h-6 w-6 rounded-full border"
                              style={{ backgroundColor: color.hex }}
                            />
                          )}
                          {!color.isDefault ? (
                            <Input
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              placeholder="Color name"
                              className="h-8 w-32 text-xs"
                            />
                          ) : (
                            <span className="text-sm font-semibold">{color.name}</span>
                          )}
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => setEditingId(null)}
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>

                      <Input
                        value={editMeaning}
                        onChange={(e) => setEditMeaning(e.target.value)}
                        placeholder="What does this highlight color mean?"
                        dir="auto"
                        className="text-sm"
                        autoFocus
                      />

                      {color.source !== "book-custom" && (
                        <Tabs
                          value={editScope}
                          onValueChange={(v) => setEditScope(v as "book" | "global")}
                        >
                          <TabsList className="grid w-full grid-cols-2">
                            <TabsTrigger value="book">This Book Only</TabsTrigger>
                            <TabsTrigger value="global">All Books (Global)</TabsTrigger>
                          </TabsList>
                        </Tabs>
                      )}

                      <div className="flex justify-end gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setEditingId(null)}
                        >
                          Cancel
                        </Button>
                        <Button size="sm" onClick={() => handleSaveEdit(color)}>
                          <Check className="h-3.5 w-3.5" />
                          Save
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="h-7 w-7 shrink-0 rounded-full border border-black/10 shadow-xs"
                          style={{ backgroundColor: color.hex }}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold">{color.name}</span>
                            <code className="rounded bg-muted px-1 py-0.5 text-[10px] text-muted-foreground">
                              {color.hex}
                            </code>
                            {color.source === "book-override" && (
                              <Badge variant="secondary" className="text-[10px]">
                                Book Override
                              </Badge>
                            )}
                            {color.source === "book-custom" && (
                              <Badge variant="outline" className="text-[10px]">
                                Book Custom
                              </Badge>
                            )}
                          </div>
                          <p
                            className="mt-0.5 text-xs text-muted-foreground"
                            dir="auto"
                          >
                            {color.meaning}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-foreground"
                          onClick={() => startEdit(color)}
                          aria-label={`Edit ${color.name}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        {!color.isDefault && (
                          <DeleteSwallowButton
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-destructive"
                            iconClassName="h-3.5 w-3.5"
                            onDelete={() => handleDeleteCustomColor(color)}
                            aria-label={`Delete ${color.name}`}
                          />
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            <Separator className="my-3" />

            {adding ? (
              <div className="space-y-3 rounded-xl border bg-muted/30 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Add Custom Highlight Color
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => setAdding(false)}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={normalizeHex(newHex, "#A855F7")}
                    onChange={(e) => setNewHex(e.target.value.toUpperCase())}
                    className="h-9 w-11 cursor-pointer rounded-lg border bg-transparent p-0.5"
                    aria-label="Pick hex color"
                  />
                  <Input
                    value={newHex}
                    onChange={(e) => setNewHex(e.target.value)}
                    placeholder="#A855F7"
                    className="w-28 font-mono text-xs"
                    maxLength={7}
                  />
                  <Input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Color name (e.g. Purple)"
                    className="flex-1 text-xs"
                    dir="auto"
                  />
                </div>

                <Input
                  value={newMeaning}
                  onChange={(e) => setNewMeaning(e.target.value)}
                  placeholder="Meaning (e.g. Definitions, Action Items, Vocabulary...)"
                  dir="auto"
                />

                <Tabs
                  value={newScope}
                  onValueChange={(v) => setNewScope(v as "book" | "global")}
                >
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="book">This Book Only</TabsTrigger>
                    <TabsTrigger value="global">All Books (Global)</TabsTrigger>
                  </TabsList>
                </Tabs>

                <Button size="sm" onClick={handleAddColor} className="w-full">
                  <Plus className="h-4 w-4" />
                  Add Color
                </Button>
              </div>
            ) : (
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => setAdding(true)}
              >
                <Plus className="h-4 w-4" />
                Add Custom Hex Color
              </Button>
            )}
          </div>
        </ScrollArea>
      </DrawerContent>
    </Drawer>
  );
}
