"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Archive,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  Highlighter,
  Loader2,
  MessageSquareText,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { HandwritingPreview } from "@/components/reader/handwriting-canvas";
import { SwipeCardStack } from "./swipe-card-stack";
import {
  DEFAULT_HIGHLIGHT_COLORS,
  fetchAndCacheGlobalSettings,
  hexToRgba,
  loadCachedGlobalSettings,
  type HighlightColorDef,
} from "@/lib/reader-config";
import {
  formatDurationMs,
  previewIntervals,
  type SrsRating,
} from "@/lib/srs";

export interface ReviewHighlightItem {
  id: string;
  bookId: string;
  cfiRange: string;
  highlightedText: string;
  noteContent: string | null;
  handwrittenData: string | null;
  colorCode: string | null;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  dueAt: string;
  createdAt: string;
  book: { id: string; title: string; author?: string | null };
}

interface HighlightReviewDeckProps {
  onSessionChange?: () => void;
}

export function HighlightReviewDeck({ onSessionChange }: HighlightReviewDeckProps) {
  const [queue, setQueue] = useState<ReviewHighlightItem[]>([]);
  const [allBooks, setAllBooks] = useState<Array<{ id: string; title: string }>>([]);
  const [colors, setColors] = useState<HighlightColorDef[]>(DEFAULT_HIGHLIGHT_COLORS);
  const [bookFilter, setBookFilter] = useState<string>("all");
  const [colorFilter, setColorFilter] = useState<string>("all");
  const [includeAll, setIncludeAll] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showNote, setShowNote] = useState(true);

  // Session metrics
  const [reviewedCount, setReviewedCount] = useState(0);
  const [passedCount, setPassedCount] = useState(0);
  const [lapseCount, setLapseCount] = useState(0);
  const [sessionElapsedMs, setSessionElapsedMs] = useState(0);

  const cardStartRef = useRef<number>(Date.now());
  const cardAccumulatedRef = useRef<number>(0);

  useEffect(() => {
    setColors(loadCachedGlobalSettings().highlightColors);
    fetchAndCacheGlobalSettings()
      .then((s) => setColors(s.highlightColors))
      .catch(() => {});
  }, []);

  const loadQueue = useCallback(
    async (opts?: { all?: boolean; bookId?: string; color?: string }) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ type: "highlight" });
        const useAll = opts?.all ?? includeAll;
        const useBook = opts?.bookId ?? bookFilter;
        const useColor = opts?.color ?? colorFilter;
        if (useAll) params.set("includeAll", "true");
        if (useBook !== "all") params.set("bookId", useBook);
        if (useColor !== "all") params.set("color", useColor);

        const res = await fetch(`/api/review/queue?${params.toString()}`);
        if (!res.ok) throw new Error();
        const data = await res.json();
        const items = (data.items || []) as ReviewHighlightItem[];
        setQueue(items);

        // Populate book filter options from loaded highlights
        if (useBook === "all" && items.length > 0) {
          const map = new Map<string, string>();
          for (const item of items) {
            if (item.book?.id) map.set(item.book.id, item.book.title);
          }
          setAllBooks(
            Array.from(map.entries())
              .map(([id, title]) => ({ id, title }))
              .sort((a, b) => a.title.localeCompare(b.title))
          );
        }

        cardStartRef.current = Date.now();
        cardAccumulatedRef.current = 0;
      } catch {
        toast.error("Failed to load highlights for review");
      } finally {
        setLoading(false);
      }
    },
    [bookFilter, colorFilter, includeAll]
  );

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  // Live session timer + tab visibility pause
  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState === "visible" && queue.length > 0) {
        setSessionElapsedMs((prev) => prev + 1000);
      }
    }, 1000);

    function handleVisibility() {
      if (document.visibilityState === "hidden") {
        cardAccumulatedRef.current += Date.now() - cardStartRef.current;
      } else {
        cardStartRef.current = Date.now();
      }
    }

    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [queue.length]);

  const currentCard = queue[0] || null;

  const intervals = useMemo(
    () => (currentCard ? previewIntervals(currentCard) : null),
    [currentCard]
  );

  const resolveHex = useCallback(
    (code: string | null) => {
      const def = colors.find((c) => c.id === (code || "yellow"));
      return def?.hex || "#facc15";
    },
    [colors]
  );

  const handleRate = useCallback(
    async (rating: SrsRating) => {
      if (!currentCard || submitting) return;
      setSubmitting(true);

      const durationMs =
        cardAccumulatedRef.current +
        (document.visibilityState === "visible" ? Date.now() - cardStartRef.current : 0);

      const ratedCard = currentCard;
      setQueue((prev) => {
        const rest = prev.slice(1);
        if (rating === 1) {
          // Re-queue mistake within current session
          const insertAt = Math.min(rest.length, 2);
          const updatedCard: ReviewHighlightItem = {
            ...ratedCard,
            repetitions: 0,
            lapses: ratedCard.lapses + 1,
            intervalDays: 0,
          };
          return [...rest.slice(0, insertAt), updatedCard, ...rest.slice(insertAt)];
        }
        return rest;
      });

      setReviewedCount((c) => c + 1);
      if (rating >= 3) setPassedCount((c) => c + 1);
      if (rating === 1) setLapseCount((c) => c + 1);

      cardStartRef.current = Date.now();
      cardAccumulatedRef.current = 0;

      try {
        const res = await fetch("/api/review/log", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            itemType: "highlight",
            itemId: ratedCard.id,
            rating,
            durationMs,
          }),
        });
        if (!res.ok) throw new Error();
        onSessionChange?.();
      } catch {
        toast.error("Failed to save highlight review");
      } finally {
        setSubmitting(false);
      }
    },
    [currentCard, submitting, onSessionChange]
  );

  async function handleArchiveFromReview(item: ReviewHighlightItem) {
    setQueue((prev) => prev.filter((h) => h.id !== item.id));
    try {
      const res = await fetch(`/api/annotations/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archivedFromReview: true }),
      });
      if (!res.ok) throw new Error();
      toast.success("Archived from daily review (highlight kept in book)");
    } catch {
      toast.error("Failed to archive highlight");
    }
  }

  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <div className="mx-auto flex max-w-xl flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={bookFilter}
            onChange={(e) => setBookFilter(e.target.value)}
            className="h-8 max-w-[200px] rounded-lg border border-input bg-background px-2.5 text-xs"
            aria-label="Filter highlights by book"
          >
            <option value="all">All Books</option>
            {allBooks.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>

          <select
            value={colorFilter}
            onChange={(e) => setColorFilter(e.target.value)}
            className="h-8 rounded-lg border border-input bg-background px-2.5 text-xs"
            aria-label="Filter highlights by color"
          >
            <option value="all">All Colors</option>
            {colors.map((c) => (
              <option key={c.id} value={c.id}>
                {c.meaning ? `${c.name} — ${c.meaning}` : c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {queue.length > 0 && (
            <>
              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 font-medium text-foreground">
                <Highlighter className="h-3 w-3 text-primary" />
                {queue.length} due
              </span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="h-3.5 w-3.5" />
                {formatDurationMs(sessionElapsedMs)}
              </span>
            </>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-24">
          <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
        </div>
      ) : !currentCard ? (
        <div className="mx-auto max-w-lg rounded-3xl border bg-card p-8 text-center shadow-xs">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
          <h2 className="mt-4 text-xl font-bold">
            {reviewedCount > 0 ? "Daily Review Complete!" : "No Highlights Due"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {reviewedCount > 0
              ? `You reviewed ${reviewedCount} highlights in ${formatDurationMs(sessionElapsedMs)} (${lapseCount} re-queued).`
              : "Highlight passages while reading to build your daily Readwise-style review deck."}
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setIncludeAll(true);
                loadQueue({ all: true });
              }}
            >
              <RotateCcw className="h-4 w-4" />
              Review More Highlights
            </Button>
            <Button asChild>
              <Link href="/">
                <BookOpen className="h-4 w-4" />
                Back to Library
              </Link>
            </Button>
          </div>
        </div>
      ) : (
        <>
          <SwipeCardStack
            cardKey={`${currentCard.id}-${reviewedCount}`}
            onRate={handleRate}
            onFlip={() => setShowNote((s) => !s)}
            leftLabel="Review Again"
            rightLabel="Remembered"
            disabled={submitting}
          >
            <div className="flex min-h-[340px] flex-col justify-between overflow-hidden rounded-3xl border bg-card shadow-md">
              {/* Highlight Color Top Accent */}
              <div
                className="h-2 w-full"
                style={{ backgroundColor: resolveHex(currentCard.colorCode) }}
              />

              <div className="flex flex-1 flex-col justify-between p-6 sm:p-8">
                {/* Book Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold" dir="auto">
                      {currentCard.book.title}
                    </h3>
                    {currentCard.book.author && (
                      <p className="truncate text-xs text-muted-foreground" dir="auto">
                        {currentCard.book.author}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {currentCard.lapses > 0 && (
                      <span className="rounded-md bg-rose-500/10 px-2 py-0.5 text-[10px] font-medium text-rose-600 dark:text-rose-400">
                        {currentCard.lapses}× missed
                      </span>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground"
                      title="Open in book"
                      asChild
                    >
                      <Link
                        href={`/read/${currentCard.bookId}?cfi=${encodeURIComponent(currentCard.cfiRange)}`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <ExternalLink className="h-4 w-4" />
                      </Link>
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      title="Archive from daily review"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleArchiveFromReview(currentCard);
                      }}
                    >
                      <Archive className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {/* Highlight Quote */}
                <blockquote
                  className="my-6 rounded-2xl p-4 font-serif text-lg leading-relaxed sm:text-xl"
                  style={{
                    backgroundColor: hexToRgba(resolveHex(currentCard.colorCode), 0.14),
                    borderInlineStart: `4px solid ${resolveHex(currentCard.colorCode)}`,
                  }}
                  dir="auto"
                >
                  &ldquo;{currentCard.highlightedText}&rdquo;
                </blockquote>

                {/* Personal Note / Handwriting */}
                {(currentCard.noteContent || currentCard.handwrittenData) && (
                  <div className="space-y-2 border-t pt-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowNote((s) => !s);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                    >
                      <MessageSquareText className="h-3.5 w-3.5" />
                      {showNote ? "Hide Note" : "Show Note"}
                    </button>
                    {showNote && (
                      <div className="space-y-2">
                        {currentCard.noteContent && (
                          <p className="text-sm text-foreground/90" dir="auto">
                            {currentCard.noteContent}
                          </p>
                        )}
                        {currentCard.handwrittenData && (
                          <HandwritingPreview data={currentCard.handwrittenData} />
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Footer meta */}
                <div className="mt-4 flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>Swipe ← Review Again · → Remembered</span>
                  <span>Reps: {currentCard.repetitions}</span>
                </div>
              </div>
            </div>
          </SwipeCardStack>

          {/* 4-button Anki Rating Bar */}
          {intervals && (
            <div className="mx-auto grid max-w-xl grid-cols-4 gap-2">
              {(
                [
                  {
                    rating: 1 as SrsRating,
                    label: "Again",
                    cls: "border-rose-500/30 bg-rose-500/10 text-rose-700 hover:bg-rose-500/20 dark:text-rose-300",
                  },
                  {
                    rating: 2 as SrsRating,
                    label: "Hard",
                    cls: "border-amber-500/30 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300",
                  },
                  {
                    rating: 3 as SrsRating,
                    label: "Good",
                    cls: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300",
                  },
                  {
                    rating: 4 as SrsRating,
                    label: "Easy",
                    cls: "border-sky-500/30 bg-sky-500/10 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300",
                  },
                ] as const
              ).map((btn) => (
                <button
                  key={btn.rating}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleRate(btn.rating)}
                  className={`flex flex-col items-center justify-center rounded-2xl border px-2 py-2.5 text-center transition-colors disabled:opacity-50 ${btn.cls}`}
                >
                  <span className="text-xs font-semibold sm:text-sm">{btn.label}</span>
                  <span className="mt-0.5 text-[11px] opacity-80 tabular-nums">
                    {intervals[btn.rating]}
                  </span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
