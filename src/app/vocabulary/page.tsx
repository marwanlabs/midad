"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BookMarked,
  CheckCircle2,
  Circle,
  GraduationCap,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserPen,
} from "lucide-react";
import { toast } from "sonner";
import { AppHeader } from "@/components/app-header";
import { ExportDialog } from "@/components/export-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  cacheVocabularyList,
  enqueueSync,
  getCachedVocabularyList,
} from "@/lib/offline-store";
import { isArabicText } from "@/lib/utils";

interface VocabItem {
  id: string;
  bookId: string | null;
  word: string;
  contextSentence: string | null;
  translation: string;
  sourceLanguage: string | null;
  targetLanguage: string | null;
  mastered: boolean;
  source: string | null;
  createdAt: string;
  book?: { id: string; title: string } | null;
}

export default function VocabularyPage() {
  const [items, setItems] = useState<VocabItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "learning" | "mastered">("all");
  const [sourceFilter, setSourceFilter] = useState<"all" | "auto" | "manual">("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "alpha">("newest");

  // Manual add modal
  const [addOpen, setAddOpen] = useState(false);
  const [newWord, setNewWord] = useState("");
  const [newTranslation, setNewTranslation] = useState("");
  const [newContext, setNewContext] = useState("");
  const [saving, setSaving] = useState(false);

  // Flashcard Study Mode
  const [studyOpen, setStudyOpen] = useState(false);
  const [studyIdx, setStudyIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);

  const studyDeck = items.filter((i) => !i.mastered);
  const currentCard = studyDeck[studyIdx] || null;

  const fetchVocab = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (statusFilter === "learning") params.set("mastered", "false");
      if (statusFilter === "mastered") params.set("mastered", "true");
      if (sourceFilter !== "all") params.set("source", sourceFilter);

      const res = await fetch(`/api/vocabulary?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        const list = (data.items || []) as VocabItem[];
        setItems(list);
        if (!query.trim() && statusFilter === "all" && sourceFilter === "all") {
          await cacheVocabularyList(list);
        }
        return;
      }
      throw new Error("Offline");
    } catch {
      const cached = await getCachedVocabularyList<VocabItem>();
      if (cached.length > 0) {
        setItems(cached);
      } else {
        toast.error("Failed to load vocabulary");
      }
    } finally {
      setLoading(false);
    }
  }, [query, statusFilter, sourceFilter]);

  useEffect(() => {
    const timer = setTimeout(fetchVocab, 200);
    return () => clearTimeout(timer);
  }, [fetchVocab]);

  async function handleManualAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newWord.trim() || !newTranslation.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/vocabulary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          word: newWord.trim(),
          translation: newTranslation.trim(),
          contextSentence: newContext.trim() || null,
          sourceLanguage: isArabicText(newWord) ? "ar" : "en",
          targetLanguage: isArabicText(newTranslation) ? "ar" : "en",
          source: "manual",
        }),
      });
      if (!res.ok) throw new Error();
      toast.success("Word added manually");
      setNewWord("");
      setNewTranslation("");
      setNewContext("");
      setAddOpen(false);
      fetchVocab();
    } catch {
      toast.error("Failed to add word");
    } finally {
      setSaving(false);
    }
  }

  async function toggleMastered(item: VocabItem) {
    const nextMastered = !item.mastered;
    setItems((prev) =>
      prev.map((v) => (v.id === item.id ? { ...v, mastered: nextMastered } : v))
    );
    try {
      const res = await fetch(`/api/vocabulary/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mastered: nextMastered }),
      });
      if (!res.ok) throw new Error();
    } catch {
      await enqueueSync("toggleMastered", { id: item.id, mastered: nextMastered });
      toast.info("Saved offline — will sync when back online");
    }
  }

  async function deleteItem(id: string) {
    setItems((prev) => prev.filter((v) => v.id !== id));
    try {
      const res = await fetch(`/api/vocabulary/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      toast.success("Word removed");
    } catch {
      await enqueueSync("deleteVocab", { id });
      toast.info("Removed offline — will sync when back online");
    }
  }

  return (
    <div className="min-h-dvh pb-20 md:pb-8">
      <AppHeader
        rightSlot={
          <div className="flex items-center gap-1.5">
            {studyDeck.length > 0 && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setStudyIdx(0);
                  setRevealed(false);
                  setStudyOpen(true);
                }}
              >
                <GraduationCap className="h-4 w-4" />
                <span className="hidden sm:inline">Study ({studyDeck.length})</span>
              </Button>
            )}
            <Dialog open={addOpen} onOpenChange={setAddOpen}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="h-4 w-4" />
                  <span className="hidden sm:inline">Add Word</span>
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Add Vocabulary Manually</DialogTitle>
                  <DialogDescription>
                    Add a word and its definition directly to your manual vocabulary list.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleManualAdd} className="space-y-3 pt-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      Word
                    </label>
                    <Input
                      value={newWord}
                      onChange={(e) => setNewWord(e.target.value)}
                      placeholder="e.g. بلاغة or ephemeral"
                      dir="auto"
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      Definition / Translation
                    </label>
                    <Input
                      value={newTranslation}
                      onChange={(e) => setNewTranslation(e.target.value)}
                      placeholder="Meaning or translation"
                      dir="auto"
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      Context Sentence (optional)
                    </label>
                    <Input
                      value={newContext}
                      onChange={(e) => setNewContext(e.target.value)}
                      placeholder="Example sentence..."
                      dir="auto"
                    />
                  </div>
                  <Button type="submit" disabled={saving} className="w-full">
                    {saving ? "Saving..." : "Save Word"}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
            <div className="hidden sm:block">
              <ExportDialog />
            </div>
          </div>
        }
      />

      <main className="mx-auto max-w-5xl px-4 py-6 md:ps-64">
        <div className="mb-5">
          <h1 className="text-2xl font-bold tracking-tight">Vocabulary Builder</h1>
          <p className="text-sm text-muted-foreground">
            Filter between words auto-saved from reading lookups and words added manually.
          </p>
        </div>

        <div className="mb-4 space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search saved words, definitions, or context..."
              className="pl-9"
              dir="auto"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Source filter: All / Auto-saved / Manual */}
            <div className="flex gap-1.5">
              {(
                [
                  { id: "all", label: "All Sources" },
                  { id: "auto", label: "Auto-saved (Reading)" },
                  { id: "manual", label: "Manual" },
                ] as const
              ).map((tab) => (
                <Button
                  key={tab.id}
                  size="sm"
                  variant={sourceFilter === tab.id ? "default" : "outline"}
                  onClick={() => setSourceFilter(tab.id)}
                >
                  {tab.label}
                </Button>
              ))}
            </div>

            {/* Mastery & Sort */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(["all", "learning", "mastered"] as const).map((tab) => (
                <Button
                  key={tab}
                  size="sm"
                  variant={statusFilter === tab ? "secondary" : "ghost"}
                  onClick={() => setStatusFilter(tab)}
                  className="capitalize"
                >
                  {tab}
                </Button>
              ))}
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as "newest" | "oldest" | "alpha")}
                className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
                aria-label="Sort vocabulary"
              >
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
                <option value="alpha">A → Z</option>
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-card/50 px-6 py-16 text-center">
            <BookMarked className="h-10 w-10 text-muted-foreground/60" />
            <h2 className="mt-3 text-base font-semibold">No saved words yet</h2>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              Select any word while reading to auto-save it here, or click &ldquo;Add Word&rdquo; to add one manually.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {[...items]
              .sort((a, b) => {
                if (sortBy === "alpha") return a.word.localeCompare(b.word);
                if (sortBy === "oldest") {
                  return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
                }
                return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
              })
              .map((item) => {
              const isManual = item.source === "manual";
              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border bg-card p-4 transition-opacity ${
                    item.mastered ? "opacity-70" : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-semibold" dir="auto">
                          {item.word}
                        </h3>
                        {item.sourceLanguage && (
                          <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase text-muted-foreground">
                            {item.sourceLanguage}
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                            isManual
                              ? "bg-blue-500/15 text-blue-600 dark:text-blue-400"
                              : "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                          }`}
                        >
                          {isManual ? (
                            <>
                              <UserPen className="h-3 w-3" /> Manual
                            </>
                          ) : (
                            <>
                              <Sparkles className="h-3 w-3" /> Auto-saved
                            </>
                          )}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-foreground/90" dir="auto">
                        {item.translation}
                      </p>
                      {item.contextSentence && (
                        <blockquote
                          className="mt-2 border-l-2 border-primary/40 pl-3 text-xs italic text-muted-foreground"
                          dir="auto"
                        >
                          &ldquo;{item.contextSentence}&rdquo;
                        </blockquote>
                      )}
                      {item.book && (
                        <Link
                          href={`/read/${item.book.id}`}
                          className="mt-2 inline-block text-xs font-medium text-primary hover:underline"
                        >
                          From: {item.book.title}
                        </Link>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => toggleMastered(item)}
                        title={item.mastered ? "Mark as learning" : "Mark as mastered"}
                      >
                        {item.mastered ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                        ) : (
                          <Circle className="h-5 w-5 text-muted-foreground" />
                        )}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => deleteItem(item.id)}
                        title="Delete word"
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Flashcard Study Mode Dialog */}
      <Dialog open={studyOpen} onOpenChange={setStudyOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-primary" />
                Flashcard Study
              </span>
              {studyDeck.length > 0 && (
                <span className="text-xs font-normal text-muted-foreground tabular-nums">
                  {Math.min(studyIdx + 1, studyDeck.length)} / {studyDeck.length}
                </span>
              )}
            </DialogTitle>
            <DialogDescription>
              Tap the card to reveal the definition, then mark as Mastered or continue.
            </DialogDescription>
          </DialogHeader>

          {currentCard ? (
            <div className="space-y-4 pt-2">
              <button
                type="button"
                onClick={() => setRevealed((r) => !r)}
                className="flex min-h-48 w-full cursor-pointer flex-col items-center justify-center rounded-2xl border bg-muted/40 p-6 text-center transition-colors hover:bg-muted/60"
              >
                <h3 className="font-serif text-3xl font-bold" dir="auto">
                  {currentCard.word}
                </h3>
                {currentCard.contextSentence && (
                  <p className="mt-3 text-xs italic text-muted-foreground" dir="auto">
                    &ldquo;{currentCard.contextSentence}&rdquo;
                  </p>
                )}
                {revealed ? (
                  <div className="mt-4 w-full border-t pt-4">
                    <p className="text-base font-medium text-primary" dir="auto">
                      {currentCard.translation}
                    </p>
                  </div>
                ) : (
                  <span className="mt-5 text-xs text-muted-foreground">
                    Tap to reveal meaning
                  </span>
                )}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setRevealed(false);
                    setStudyIdx((i) => (i + 1) % studyDeck.length);
                  }}
                >
                  Keep Learning →
                </Button>
                <Button
                  onClick={async () => {
                    await toggleMastered(currentCard);
                    setRevealed(false);
                    setStudyIdx((i) =>
                      i >= studyDeck.length - 1 ? 0 : i
                    );
                  }}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Mastered ✓
                </Button>
              </div>
            </div>
          ) : (
            <div className="py-10 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
              <p className="mt-2 font-medium">All words mastered!</p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
