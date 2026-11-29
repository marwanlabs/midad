"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BookMarked, CheckCircle2, Circle, Loader2, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppHeader } from "@/components/app-header";
import { ExportDialog } from "@/components/export-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface VocabItem {
  id: string;
  bookId: string | null;
  word: string;
  contextSentence: string | null;
  translation: string;
  sourceLanguage: string | null;
  targetLanguage: string | null;
  mastered: boolean;
  createdAt: string;
  book?: { id: string; title: string } | null;
}

export default function VocabularyPage() {
  const [items, setItems] = useState<VocabItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "learning" | "mastered">("all");

  const fetchVocab = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (filter === "learning") params.set("mastered", "false");
      if (filter === "mastered") params.set("mastered", "true");

      const res = await fetch(`/api/vocabulary?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
      }
    } catch {
      toast.error("Failed to load vocabulary");
    } finally {
      setLoading(false);
    }
  }, [query, filter]);

  useEffect(() => {
    const timer = setTimeout(fetchVocab, 200);
    return () => clearTimeout(timer);
  }, [fetchVocab]);

  async function toggleMastered(item: VocabItem) {
    try {
      const res = await fetch(`/api/vocabulary/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mastered: !item.mastered }),
      });
      if (!res.ok) throw new Error();
      setItems((prev) =>
        prev.map((v) => (v.id === item.id ? { ...v, mastered: !v.mastered } : v))
      );
    } catch {
      toast.error("Could not update word");
    }
  }

  async function deleteItem(id: string) {
    try {
      const res = await fetch(`/api/vocabulary/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setItems((prev) => prev.filter((v) => v.id !== id));
      toast.success("Word removed");
    } catch {
      toast.error("Could not delete word");
    }
  }

  return (
    <div className="min-h-dvh pb-20 md:pb-8">
      <AppHeader rightSlot={<ExportDialog />} />

      <main className="mx-auto max-w-4xl px-4 py-6">
        <div className="mb-5">
          <h1 className="text-2xl font-bold tracking-tight">Vocabulary Builder</h1>
          <p className="text-sm text-muted-foreground">
            Review words saved while reading, with definitions and original context.
          </p>
        </div>

        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter saved words or definitions..."
              className="pl-9"
              dir="auto"
            />
          </div>
          <div className="flex gap-1.5">
            {(["all", "learning", "mastered"] as const).map((tab) => (
              <Button
                key={tab}
                size="sm"
                variant={filter === tab ? "default" : "outline"}
                onClick={() => setFilter(tab)}
                className="capitalize"
              >
                {tab}
              </Button>
            ))}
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
              Select any word while reading a book to look it up offline and save it here.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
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
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
