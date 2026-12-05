"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BarChart3,
  Clock,
  Flame,
  Headphones,
  Loader2,
  Target,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { formatDurationMs } from "@/lib/srs";

interface DailyPoint {
  date: string;
  vocabMs: number;
  highlightMs: number;
  vocabCount: number;
  highlightCount: number;
  listeningMs?: number;
}

interface ReviewStats {
  todayMs: number;
  todayCount: number;
  weekMs: number;
  totalMs: number;
  todayListeningMs?: number;
  weekListeningMs?: number;
  totalListeningMs?: number;
  totalCount: number;
  streakDays: number;
  retentionRate: number;
  dailySeries: DailyPoint[];
  mostMissed: {
    vocab: Array<{
      id: string;
      word: string;
      translation: string;
      lapses: number;
      book?: { id: string; title: string } | null;
    }>;
    highlights: Array<{
      id: string;
      bookId: string;
      highlightedText: string;
      lapses: number;
      book: { id: string; title: string };
    }>;
  };
}

interface TimeSpentViewProps {
  refreshKey?: number;
}

export function TimeSpentView({ refreshKey = 0 }: TimeSpentViewProps) {
  const [stats, setStats] = useState<ReviewStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [days, setDays] = useState<7 | 14>(14);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/review/stats?days=${days}`)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => {
        if (active) setStats(data);
      })
      .catch(() => {
        if (active) toast.error("Failed to load time spent analytics");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [days, refreshKey]);

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!stats) return null;

  const maxDayMs = Math.max(
    60_000,
    ...stats.dailySeries.map((d) => d.vocabMs + d.highlightMs)
  );

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border bg-card p-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Clock className="h-4 w-4 text-primary" />
            Today
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums">
            {formatDurationMs(stats.todayMs)}
          </div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">
            {stats.todayCount} {stats.todayCount === 1 ? "card" : "cards"} reviewed
          </div>
        </div>

        <div className="rounded-2xl border bg-card p-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <TrendingUp className="h-4 w-4 text-sky-500" />
            Last 7 Days
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums">
            {formatDurationMs(stats.weekMs)}
          </div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">
            Total: {formatDurationMs(stats.totalMs)}
          </div>
        </div>

        <div className="rounded-2xl border bg-card p-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Flame className="h-4 w-4 text-amber-500" />
            Streak
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums">
            {stats.streakDays} {stats.streakDays === 1 ? "day" : "days"}
          </div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">
            {stats.totalCount} total reviews
          </div>
        </div>

        <div className="rounded-2xl border bg-card p-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Target className="h-4 w-4 text-emerald-500" />
            Retention
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums">
            {stats.retentionRate}%
          </div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">
            Good / Easy rate
          </div>
        </div>
      </div>

      {/* Audiobook listening */}
      <div className="flex items-center justify-between rounded-2xl border bg-card p-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Headphones className="h-4 w-4 text-violet-500" />
          Audiobook listening
        </div>
        <div className="text-right text-sm tabular-nums">
          <span className="font-bold">{formatDurationMs(stats.todayListeningMs ?? 0)}</span>
          <span className="text-muted-foreground"> today · </span>
          <span className="font-bold">{formatDurationMs(stats.weekListeningMs ?? 0)}</span>
          <span className="text-muted-foreground"> 7d · </span>
          <span className="font-bold">{formatDurationMs(stats.totalListeningMs ?? 0)}</span>
          <span className="text-muted-foreground"> total</span>
        </div>
      </div>

      {/* Daily Time Spent Stacked Bar Chart */}
      <div className="rounded-2xl border bg-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold">
              <BarChart3 className="h-4 w-4 text-primary" />
              Daily Time Spent
            </h3>
            <p className="text-xs text-muted-foreground">
              Time spent reviewing Vocabulary Flashcards and Highlights
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-primary" />
                Highlights
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
                Vocabulary
              </span>
            </div>
            <div className="flex rounded-lg border bg-muted/40 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setDays(7)}
                className={`rounded-md px-2 py-0.5 ${
                  days === 7 ? "bg-background font-medium shadow-xs" : "text-muted-foreground"
                }`}
              >
                7d
              </button>
              <button
                type="button"
                onClick={() => setDays(14)}
                className={`rounded-md px-2 py-0.5 ${
                  days === 14 ? "bg-background font-medium shadow-xs" : "text-muted-foreground"
                }`}
              >
                14d
              </button>
            </div>
          </div>
        </div>

        <div className="flex h-44 items-end gap-1.5 pt-4 sm:gap-2">
          {stats.dailySeries.map((day) => {
            const totalDayMs = day.vocabMs + day.highlightMs;
            const highlightPct = Math.round((day.highlightMs / maxDayMs) * 100);
            const vocabPct = Math.round((day.vocabMs / maxDayMs) * 100);
            const shortDate = day.date.slice(5); // MM-DD
            return (
              <div
                key={day.date}
                className="group relative flex h-full flex-1 flex-col items-center justify-end"
                title={`${day.date}: ${formatDurationMs(totalDayMs)} (${day.highlightCount} highlights, ${day.vocabCount} vocab)`}
              >
                <div className="flex w-full max-w-[28px] flex-1 flex-col justify-end overflow-hidden rounded-t-md bg-muted/40">
                  {day.vocabMs > 0 && (
                    <div
                      className="w-full bg-emerald-500 transition-all"
                      style={{ height: `${Math.max(4, vocabPct)}%` }}
                    />
                  )}
                  {day.highlightMs > 0 && (
                    <div
                      className="w-full bg-primary transition-all"
                      style={{ height: `${Math.max(4, highlightPct)}%` }}
                    />
                  )}
                </div>
                <span className="mt-1.5 text-[10px] text-muted-foreground tabular-nums">
                  {shortDate}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Needs Reinforcement (Most Missed Cards) */}
      {(stats.mostMissed.vocab.length > 0 || stats.mostMissed.highlights.length > 0) && (
        <div className="grid gap-4 md:grid-cols-2">
          {stats.mostMissed.vocab.length > 0 && (
            <div className="rounded-2xl border bg-card p-5">
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <AlertTriangle className="h-4 w-4 text-rose-500" />
                Vocabulary Needing Reinforcement
              </h3>
              <div className="mt-3 space-y-2">
                {stats.mostMissed.vocab.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-muted/40 px-3 py-2 text-sm"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold" dir="auto">
                        {v.word}
                      </span>
                      <span className="mx-1.5 text-muted-foreground">—</span>
                      <span className="text-muted-foreground" dir="auto">
                        {v.translation}
                      </span>
                    </div>
                    <span className="shrink-0 rounded-md bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      {v.lapses}×
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {stats.mostMissed.highlights.length > 0 && (
            <div className="rounded-2xl border bg-card p-5">
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                Highlights Needing Reinforcement
              </h3>
              <div className="mt-3 space-y-2">
                {stats.mostMissed.highlights.map((h) => (
                  <Link
                    key={h.id}
                    href={`/read/${h.bookId}`}
                    className="flex items-start justify-between gap-2 rounded-xl bg-muted/40 px-3 py-2 text-sm transition-colors hover:bg-muted/70"
                  >
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-xs" dir="auto">
                        &ldquo;{h.highlightedText}&rdquo;
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {h.book.title}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      {h.lapses}×
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
