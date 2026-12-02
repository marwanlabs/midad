"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Eye,
  GraduationCap,
  Loader2,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SwipeCardStack } from "./swipe-card-stack";
import {
  formatDurationMs,
  previewIntervals,
  type SrsRating,
} from "@/lib/srs";

export interface ReviewVocabItem {
  id: string;
  bookId: string | null;
  word: string;
  contextSentence: string | null;
  translation: string;
  sourceLanguage: string | null;
  targetLanguage: string | null;
  mastered: boolean | null;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  dueAt: string;
  book?: { id: string; title: string } | null;
}

interface VocabFlashcardDeckProps {
  onSessionChange?: () => void;
}

export function VocabFlashcardDeck({ onSessionChange }: VocabFlashcardDeckProps) {
  const [queue, setQueue] = useState<ReviewVocabItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [includeAll, setIncludeAll] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Session metrics
  const [reviewedCount, setReviewedCount] = useState(0);
  const [passedCount, setPassedCount] = useState(0);
  const [lapseCount, setLapseCount] = useState(0);
  const [sessionElapsedMs, setSessionElapsedMs] = useState(0);

  // Active card timer (auto-pauses when tab is hidden)
  const cardStartRef = useRef<number>(Date.now());
  const cardAccumulatedRef = useRef<number>(0);

  const loadQueue = useCallback(async (all: boolean) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/review/queue?type=vocab&includeAll=${all}`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      setQueue(data.items || []);
      setRevealed(false);
      cardStartRef.current = Date.now();
      cardAccumulatedRef.current = 0;
    } catch {
      toast.error("Failed to load vocabulary flashcards");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQueue(includeAll);
  }, [includeAll, loadQueue]);

  // Live session timer + visibility pause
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

  const handleRate = useCallback(
    async (rating: SrsRating) => {
      if (!currentCard || submitting) return;
      setSubmitting(true);

      const durationMs =
        cardAccumulatedRef.current +
        (document.visibilityState === "visible" ? Date.now() - cardStartRef.current : 0);

      // Optimistic queue update
      const ratedCard = currentCard;
      setQueue((prev) => {
        const rest = prev.slice(1);
        if (rating === 1) {
          // Re-queue mistake 2-3 cards later in the current session (Anki-style)
          const insertAt = Math.min(rest.length, 2);
          const updatedCard: ReviewVocabItem = {
            ...ratedCard,
            repetitions: 0,
            lapses: ratedCard.lapses + 1,
            intervalDays: 0,
          };
          return [...rest.slice(0, insertAt), updatedCard, ...rest.slice(insertAt)];
        }
        return rest;
      });

      setRevealed(false);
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
            itemType: "vocab",
            itemId: ratedCard.id,
            rating,
            durationMs,
          }),
        });
        if (!res.ok) throw new Error();
        onSessionChange?.();
      } catch {
        toast.error("Failed to save review progress");
      } finally {
        setSubmitting(false);
      }
    },
    [currentCard, submitting, onSessionChange]
  );

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!currentCard) {
    const accuracy =
      reviewedCount > 0 ? Math.round((passedCount / reviewedCount) * 100) : 100;
    return (
      <div className="mx-auto max-w-lg rounded-3xl border bg-card p-8 text-center shadow-xs">
        <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
        <h2 className="mt-4 text-xl font-bold">
          {reviewedCount > 0 ? "Session Complete!" : "All Caught Up!"}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {reviewedCount > 0
            ? `You reviewed ${reviewedCount} cards with ${accuracy}% retention in ${formatDurationMs(sessionElapsedMs)}.`
            : "No vocabulary cards are due right now."}
        </p>

        {reviewedCount > 0 && (
          <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl bg-muted/50 p-3 text-center">
            <div>
              <div className="text-lg font-bold tabular-nums">{reviewedCount}</div>
              <div className="text-[11px] text-muted-foreground">Reviewed</div>
            </div>
            <div>
              <div className="text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {accuracy}%
              </div>
              <div className="text-[11px] text-muted-foreground">Retention</div>
            </div>
            <div>
              <div className="text-lg font-bold tabular-nums text-rose-600 dark:text-rose-400">
                {lapseCount}
              </div>
              <div className="text-[11px] text-muted-foreground">Lapses</div>
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button
            variant="outline"
            onClick={() => {
              setIncludeAll(true);
              loadQueue(true);
            }}
          >
            <RotateCcw className="h-4 w-4" />
            Practice All Words
          </Button>
          <Button asChild>
            <Link href="/vocabulary">
              <GraduationCap className="h-4 w-4" />
              Back to Vocabulary
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top status bar */}
      <div className="mx-auto flex max-w-xl flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 font-medium text-foreground">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            {queue.length} remaining
          </span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Clock className="h-3.5 w-3.5" />
            {formatDurationMs(sessionElapsedMs)}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden sm:inline">Swipe ← Again · → Good · Space to flip</span>
        </div>
      </div>

      {/* Swipeable Flashcard */}
      <SwipeCardStack
        cardKey={`${currentCard.id}-${reviewedCount}`}
        onRate={handleRate}
        onFlip={() => setRevealed((r) => !r)}
        leftLabel="Again"
        rightLabel="Good"
        disabled={submitting}
      >
        <div
          role="button"
          tabIndex={0}
          onClick={() => setRevealed((r) => !r)}
          onKeyDown={(e) => {
            if (e.key === "Enter") setRevealed((r) => !r);
          }}
          className="flex min-h-[320px] flex-col justify-between rounded-3xl border bg-card p-6 shadow-md transition-colors hover:border-primary/40 sm:p-8"
        >
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              {currentCard.sourceLanguage && (
                <span className="rounded-md bg-muted px-2 py-0.5 font-medium uppercase">
                  {currentCard.sourceLanguage}
                </span>
              )}
              {currentCard.lapses > 0 && (
                <span className="rounded-md bg-rose-500/10 px-2 py-0.5 font-medium text-rose-600 dark:text-rose-400">
                  {currentCard.lapses} {currentCard.lapses === 1 ? "lapse" : "lapses"}
                </span>
              )}
            </div>
            {currentCard.book && (
              <Link
                href={`/read/${currentCard.book.id}`}
                onClick={(e) => e.stopPropagation()}
                className="max-w-[200px] truncate text-primary hover:underline"
              >
                {currentCard.book.title}
              </Link>
            )}
          </div>

          <div className="my-6 flex flex-col items-center justify-center text-center">
            <h3 className="font-serif text-3xl font-bold tracking-tight sm:text-4xl" dir="auto">
              {currentCard.word}
            </h3>
            {currentCard.contextSentence && (
              <blockquote
                className="mt-4 max-w-md text-sm italic text-muted-foreground"
                dir="auto"
              >
                &ldquo;{currentCard.contextSentence}&rdquo;
              </blockquote>
            )}

            {revealed ? (
              <div className="mt-6 w-full border-t pt-5">
                <p className="text-lg font-semibold text-primary sm:text-xl" dir="auto">
                  {currentCard.translation}
                </p>
              </div>
            ) : (
              <div className="mt-8 inline-flex items-center gap-1.5 rounded-full bg-muted/70 px-3.5 py-1.5 text-xs font-medium text-muted-foreground">
                <Eye className="h-3.5 w-3.5" />
                Tap card or press Space to reveal
              </div>
            )}
          </div>

          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Ease: {currentCard.easeFactor.toFixed(2)}</span>
            <span>Reps: {currentCard.repetitions}</span>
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
                keyHint: "1",
                cls: "border-rose-500/30 bg-rose-500/10 text-rose-700 hover:bg-rose-500/20 dark:text-rose-300",
              },
              {
                rating: 2 as SrsRating,
                label: "Hard",
                keyHint: "2",
                cls: "border-amber-500/30 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300",
              },
              {
                rating: 3 as SrsRating,
                label: "Good",
                keyHint: "3",
                cls: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300",
              },
              {
                rating: 4 as SrsRating,
                label: "Easy",
                keyHint: "4",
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
    </div>
  );
}
