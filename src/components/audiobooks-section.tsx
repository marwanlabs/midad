"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, Headphones, Loader2, MoreVertical, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatRelativeTime, getOrCreateDeviceIdentity } from "@/lib/device-identity";
import { formatDuration, formatRemaining } from "@/lib/audiobook-position";
import { UploadAudiobookDialog } from "@/components/upload-audiobook-dialog";

interface AudiobookItem {
  id: string;
  title: string;
  author: string | null;
  hasCover: boolean;
  totalDurationSec: number;
  trackCount: number;
  linkedBook: { id: string; title: string } | null;
  progress: { progressPercentage: number; globalPositionSec: number; finished: boolean } | null;
}

interface ContinueEntry {
  deviceId: string;
  deviceName: string;
  audiobookId: string;
  title: string;
  author: string | null;
  hasCover: boolean;
  totalDurationSec: number;
  globalPositionSec: number;
  progressPercentage: number;
  updatedAt: string;
}

interface ListResponse {
  audiobooks: AudiobookItem[];
  continueListening: { thisDevice: ContinueEntry | null; otherDevices: ContinueEntry[] };
}

function useAudiobooks() {
  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const { deviceId } = getOrCreateDeviceIdentity();
      const res = await fetch(`/api/audiobooks?deviceId=${encodeURIComponent(deviceId)}`);
      if (res.ok) setData(await res.json());
    } catch {
      // offline
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { data, loading, refresh };
}

function Cover({ id, hasCover, className }: { id: string; hasCover: boolean; className?: string }) {
  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br from-violet-500/30 to-sky-500/20 ${className ?? ""}`}
    >
      {hasCover ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/audiobooks/${id}/cover`} alt="" className="h-full w-full object-cover" />
      ) : (
        <Headphones className="h-6 w-6 text-muted-foreground/60" />
      )}
    </div>
  );
}

export function ContinueListeningCard() {
  const { data } = useAudiobooks();
  const cl = data?.continueListening;
  const primary =
    cl?.thisDevice ??
    (data?.audiobooks.find((b) => b.progress && !b.progress.finished && b.progress.progressPercentage > 0) ?? null);
  if (!cl || (!primary && cl.otherDevices.length === 0)) return null;

  const primaryEntry = primary
    ? "audiobookId" in primary
      ? primary
      : {
          audiobookId: primary.id,
          title: primary.title,
          author: primary.author,
          hasCover: primary.hasCover,
          totalDurationSec: primary.totalDurationSec,
          globalPositionSec: primary.progress?.globalPositionSec ?? 0,
          progressPercentage: primary.progress?.progressPercentage ?? 0,
        }
    : null;

  return (
    <div className="mb-6 space-y-2">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Continue listening
      </h2>
      {primaryEntry && (
        <Link
          href={`/listen/${primaryEntry.audiobookId}`}
          className="flex items-center gap-3 rounded-2xl border bg-card p-3 transition-colors hover:bg-accent/40"
        >
          <Cover id={primaryEntry.audiobookId} hasCover={primaryEntry.hasCover} className="h-16 w-16 rounded-xl" />
          <div className="min-w-0 flex-1">
            <p className="line-clamp-1 text-sm font-semibold">{primaryEntry.title}</p>
            {primaryEntry.author && (
              <p className="line-clamp-1 text-xs text-muted-foreground">{primaryEntry.author}</p>
            )}
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-violet-500"
                style={{ width: `${Math.min(100, primaryEntry.progressPercentage)}%` }}
              />
            </div>
            <p className="mt-1 text-[11px] tabular-nums text-muted-foreground">
              {formatDuration(primaryEntry.globalPositionSec)} ·{" "}
              {formatRemaining(primaryEntry.totalDurationSec - primaryEntry.globalPositionSec)} left
            </p>
          </div>
        </Link>
      )}
      {cl.otherDevices.map((o) => (
        <Link
          key={o.deviceId}
          href={`/listen/${o.audiobookId}`}
          className="flex items-center gap-3 rounded-xl border border-dashed bg-card/60 p-2.5 text-xs hover:bg-accent/40"
        >
          <Headphones className="h-4 w-4 text-violet-500" />
          <span className="min-w-0 flex-1 truncate">
            {o.deviceName}: <strong>{o.title}</strong> at {formatDuration(o.globalPositionSec)}
          </span>
          <span className="shrink-0 text-muted-foreground">{formatRelativeTime(o.updatedAt)}</span>
        </Link>
      ))}
    </div>
  );
}

export function AudiobooksSection() {
  const { data, loading, refresh } = useAudiobooks();

  async function remove(b: AudiobookItem) {
    if (!window.confirm(`Delete "${b.title}" and its audio files?`)) return;
    const res = await fetch(`/api/audiobooks/${b.id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Audiobook deleted");
      void refresh();
    } else toast.error("Failed to delete");
  }

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const list = data?.audiobooks ?? [];

  return (
    <div>
      <ContinueListeningCard />
      <div className="mb-4 flex justify-end">
        <UploadAudiobookDialog onUploaded={refresh} />
      </div>
      {list.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed py-20 text-center text-sm text-muted-foreground">
          <Headphones className="h-10 w-10" />
          No audiobooks yet. Upload one to start listening.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {list.map((b) => {
            const pct = b.progress?.progressPercentage ?? 0;
            const remaining = b.totalDurationSec - (b.progress?.globalPositionSec ?? 0);
            return (
              <div key={b.id} className="group relative">
                <Link href={`/listen/${b.id}`} className="block">
                  <div className="relative aspect-square overflow-hidden rounded-2xl border">
                    <Cover id={b.id} hasCover={b.hasCover} className="h-full w-full" />
                    <span className="absolute start-2 top-2 rounded-full bg-black/60 p-1.5 text-white">
                      <Headphones className="h-3.5 w-3.5" />
                    </span>
                    {b.progress?.finished && (
                      <span className="absolute end-2 top-2 rounded-full bg-emerald-500 p-1 text-white">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                    <div className="absolute inset-x-0 bottom-0 h-1 bg-black/20">
                      <div className="h-full bg-violet-500" style={{ width: `${Math.min(100, pct)}%` }} />
                    </div>
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm font-medium leading-snug">{b.title}</p>
                  <p className="line-clamp-1 text-xs text-muted-foreground">
                    {b.author ? `${b.author} · ` : ""}
                    {b.progress?.finished
                      ? "Finished"
                      : pct > 0
                        ? `${formatRemaining(remaining)} left`
                        : formatRemaining(b.totalDurationSec)}
                  </p>
                </Link>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="absolute end-1 top-[calc(100%-3.5rem)] h-7 w-7"
                      aria-label="Audiobook options"
                    >
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => remove(b)} className="text-destructive">
                      <Trash2 className="me-2 h-4 w-4" />
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
