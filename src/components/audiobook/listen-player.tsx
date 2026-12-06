"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  ChevronLeft,
  Headphones,
  ListMusic,
  Loader2,
  MoonStar,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { toast } from "sonner";
import {
  AudioPlayerButton,
  AudioPlayerDuration,
  AudioPlayerProgress,
  AudioPlayerProvider,
  AudioPlayerSpeed,
  AudioPlayerTime,
  useAudioPlayer,
  useAudioPlayerTime,
} from "@/components/ui/audio-player";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getOrCreateDeviceIdentity, formatRelativeTime } from "@/lib/device-identity";
import {
  formatDuration,
  formatRemaining,
  globalToPosition,
} from "@/lib/audiobook-position";

interface TrackInfo {
  id: string;
  index: number;
  title: string;
  durationSec: number;
  startOffsetSec: number;
}
interface ChapterInfo {
  index: number;
  title: string;
  trackIndex: number;
  startSec: number;
}
interface ProgressInfo {
  trackIndex: number;
  positionSec: number;
  globalPositionSec: number;
  progressPercentage: number;
  playbackRate: number;
  finished: boolean;
  updatedAt: string;
}
interface AudiobookDetail {
  id: string;
  title: string;
  author: string | null;
  narrator: string | null;
  hasCover: boolean;
  totalDurationSec: number;
  linkedBook: { id: string; title: string } | null;
  tracks: TrackInfo[];
  chapters: ChapterInfo[];
  progress: ProgressInfo | null;
  thisDeviceProgress: ProgressInfo | null;
  otherDevices: Array<Partial<ProgressInfo> & { deviceName: string }>;
}

type TrackData = { index: number };

const SPEEDS = [0.75, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5] as const;
const SKIP_BACK_SEC = 15;
const SKIP_FWD_SEC = 30;
const SLEEP_OPTIONS = [15, 30, 45, 60];

function localKey(id: string) {
  return `maktaba-listen-${id}`;
}

export function ListenPlayer({ audiobookId }: { audiobookId: string }) {
  const [data, setData] = useState<AudiobookDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const { deviceId } = getOrCreateDeviceIdentity();
    fetch(`/api/audiobooks/${audiobookId}?deviceId=${encodeURIComponent(deviceId)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Audiobook not found"))))
      .then((d) => setData(d.audiobook))
      .catch((e) => setError(e.message || "Failed to load audiobook"));
  }, [audiobookId]);

  if (error) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
        {error}
        <Button asChild variant="outline" size="sm">
          <Link href="/">Back to library</Link>
        </Button>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="flex h-dvh items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <AudioPlayerProvider<TrackData>>
      <PlayerBody audiobook={data} />
    </AudioPlayerProvider>
  );
}

function PlayerBody({ audiobook }: { audiobook: AudiobookDetail }) {
  const player = useAudioPlayer<TrackData>();
  const time = useAudioPlayerTime();
  const { tracks, chapters } = audiobook;

  const items = useMemo(
    () =>
      tracks.map((t) => ({
        id: t.id,
        src: `/api/audiobooks/${audiobook.id}/tracks/${t.id}/stream`,
        data: { index: t.index },
      })),
    [tracks, audiobook.id]
  );

  const currentIndex = player.activeItem?.data?.index ?? 0;
  const currentTrack = tracks.find((t) => t.index === currentIndex) ?? tracks[0];
  const globalSec = (currentTrack?.startOffsetSec ?? 0) + (Number.isFinite(time) ? time : 0);
  const remaining = Math.max(0, audiobook.totalDurationSec - globalSec);
  const pct = audiobook.totalDurationSec > 0 ? (globalSec / audiobook.totalDurationSec) * 100 : 0;

  const currentChapter = useMemo(() => {
    let found = chapters[0];
    for (const c of chapters) {
      if (c.trackIndex < currentIndex || (c.trackIndex === currentIndex && c.startSec <= time + 0.5)) {
        found = c;
      }
    }
    return found;
  }, [chapters, currentIndex, time]);

  // ---- refs mirroring live state for event handlers / timers ----
  const live = useRef({ trackIndex: 0, position: 0, rate: 1, playing: false });
  live.current = {
    trackIndex: currentIndex,
    position: Number.isFinite(time) ? time : 0,
    rate: player.playbackRate,
    playing: player.isPlaying,
  };
  const readyRef = useRef(false);
  const sleepEndOfTrackRef = useRef(false);
  const identity = useRef(getOrCreateDeviceIdentity());

  // ---- progress saving ----
  const saveProgress = useCallback(
    (opts: { finished?: boolean; beacon?: boolean } = {}) => {
      if (!readyRef.current) return;
      const { trackIndex, position, rate } = live.current;
      const body = JSON.stringify({
        audiobookId: audiobook.id,
        trackIndex,
        positionSec: position,
        playbackRate: rate,
        finished: Boolean(opts.finished),
        deviceId: identity.current.deviceId,
        deviceName: identity.current.deviceName,
        platform: identity.current.platform,
      });
      try {
        localStorage.setItem(
          localKey(audiobook.id),
          JSON.stringify({ trackIndex, positionSec: position, playbackRate: rate, updatedAt: Date.now() })
        );
      } catch {
        // ignore
      }
      if (opts.beacon && typeof navigator.sendBeacon === "function") {
        navigator.sendBeacon("/api/audiobooks/progress", new Blob([body], { type: "text/plain" }));
      } else {
        fetch("/api/audiobooks/progress", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          keepalive: true,
        }).catch(() => {});
      }
    },
    [audiobook.id]
  );

  // ---- session (listening time) tracking ----
  const sessionRef = useRef<{ id: string | null; acc: number; last: number }>({
    id: null,
    acc: 0,
    last: Date.now(),
  });
  const flushSession = useCallback(
    (beacon = false) => {
      const s = sessionRef.current;
      if (s.acc < 1000) return;
      const delta = s.acc;
      s.acc = 0;
      const body = JSON.stringify({
        sessionId: s.id,
        audiobookId: audiobook.id,
        deviceId: identity.current.deviceId,
        deltaMs: delta,
      });
      if (beacon && typeof navigator.sendBeacon === "function") {
        navigator.sendBeacon("/api/listening/sessions", new Blob([body], { type: "text/plain" }));
        return;
      }
      fetch("/api/listening/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (j?.sessionId) s.id = j.sessionId;
        })
        .catch(() => {
          s.acc += delta;
        });
    },
    [audiobook.id]
  );

  // ---- loading a track at a position ----
  const loadedIndexRef = useRef<number | null>(null);
  const loadTrack = useCallback(
    async (index: number, position: number, autoplay: boolean) => {
      const item = items[index];
      const audio = player.ref.current;
      if (!item || !audio) return;
      const apply = () => {
        audio.currentTime = Math.max(0, position);
        if (autoplay) audio.play().catch(() => {});
      };
      if (loadedIndexRef.current === index && audio.readyState >= 1) {
        apply();
      } else {
        loadedIndexRef.current = index;
        audio.addEventListener("loadedmetadata", apply, { once: true });
        await player.setActiveItem(item);
      }
    },
    [items, player]
  );

  const seekGlobal = useCallback(
    (targetGlobal: number, autoplay: boolean) => {
      const clamped = Math.max(0, Math.min(audiobook.totalDurationSec - 0.5, targetGlobal));
      const { trackIndex, positionSec } = globalToPosition(tracks, clamped);
      if (trackIndex === live.current.trackIndex) {
        const audio = player.ref.current;
        if (audio) audio.currentTime = positionSec;
      } else {
        void loadTrack(trackIndex, positionSec, autoplay);
      }
      setTimeout(() => saveProgress(), 300);
    },
    [audiobook.totalDurationSec, tracks, loadTrack, player.ref, saveProgress]
  );

  // ---- initial resume ----
  const initRef = useRef(false);
  useEffect(() => {
    if (initRef.current || !player.ref.current || items.length === 0) return;
    initRef.current = true;

    let local: { trackIndex: number; positionSec: number; playbackRate: number; updatedAt: number } | null = null;
    try {
      const raw = localStorage.getItem(localKey(audiobook.id));
      if (raw) local = JSON.parse(raw);
    } catch {
      local = null;
    }

    const server = audiobook.thisDeviceProgress ?? audiobook.progress;
    const serverTime = server ? new Date(server.updatedAt).getTime() : 0;
    const useLocal = local && local.updatedAt > serverTime;
    const start = useLocal
      ? { trackIndex: local!.trackIndex, positionSec: local!.positionSec, rate: local!.playbackRate, at: local!.updatedAt }
      : server
        ? {
            trackIndex: server.trackIndex,
            positionSec: server.finished ? 0 : server.positionSec,
            rate: audiobook.progress?.playbackRate ?? 1,
            at: serverTime,
          }
        : null;

    let trackIndex = 0;
    let position = 0;
    if (start) {
      const gapMs = Date.now() - start.at;
      const rewind = gapMs > 3_600_000 ? 15 : gapMs > 30_000 ? 5 : 0;
      trackIndex = Math.min(start.trackIndex, items.length - 1);
      position = Math.max(0, start.positionSec - rewind);
      if (start.rate) player.setPlaybackRate(start.rate);
    }

    void loadTrack(trackIndex, position, false).then(() => {
      readyRef.current = true;
    });

    // Offer to jump to another device that is further ahead / more recent.
    const startGlobal = (tracks[trackIndex]?.startOffsetSec ?? 0) + position;
    const newer = audiobook.otherDevices.find(
      (d) =>
        d.updatedAt &&
        new Date(d.updatedAt).getTime() > Math.max(serverTime, local?.updatedAt ?? 0) &&
        d.globalPositionSec !== undefined &&
        Math.abs(d.globalPositionSec - startGlobal) > 30
    );
    if (newer && newer.globalPositionSec !== undefined) {
      toast(`You were at ${formatDuration(newer.globalPositionSec)} on ${newer.deviceName}`, {
        description: newer.updatedAt ? formatRelativeTime(newer.updatedAt) : undefined,
        duration: 12000,
        action: {
          label: "Jump there",
          onClick: () => seekGlobal(newer.globalPositionSec!, false),
        },
      });
    }
  }, [audiobook, items, player, loadTrack, seekGlobal, tracks]);

  // ---- end of track: advance / finish / sleep-at-end ----
  useEffect(() => {
    const audio = player.ref.current;
    if (!audio) return;
    const onEnded = () => {
      const idx = live.current.trackIndex;
      if (sleepEndOfTrackRef.current) {
        sleepEndOfTrackRef.current = false;
        setSleepLabel(null);
        saveProgress();
        return;
      }
      if (idx < items.length - 1) {
        void loadTrack(idx + 1, 0, true);
        setTimeout(() => saveProgress(), 500);
      } else {
        saveProgress({ finished: true });
        flushSession();
      }
    };
    audio.addEventListener("ended", onEnded);
    return () => audio.removeEventListener("ended", onEnded);
  }, [player.ref, items.length, loadTrack, saveProgress, flushSession]);

  // ---- periodic save + session accumulation ----
  const wasPlayingRef = useRef(false);
  const pausedAtRef = useRef<number | null>(null);
  useEffect(() => {
    const playing = player.isPlaying;
    if (playing && !wasPlayingRef.current) {
      sessionRef.current.last = Date.now();
      // smart rewind after a pause
      if (pausedAtRef.current && readyRef.current) {
        const gap = Date.now() - pausedAtRef.current;
        const rewind = gap > 3_600_000 ? 15 : gap > 30_000 ? 5 : 0;
        const audio = player.ref.current;
        if (audio && rewind) audio.currentTime = Math.max(0, audio.currentTime - rewind);
      }
    }
    if (!playing && wasPlayingRef.current) {
      pausedAtRef.current = Date.now();
      saveProgress();
      flushSession();
    }
    wasPlayingRef.current = playing;
  }, [player.isPlaying, player.ref, saveProgress, flushSession]);

  useEffect(() => {
    const id = setInterval(() => {
      const now = Date.now();
      const s = sessionRef.current;
      if (live.current.playing) s.acc += now - s.last;
      s.last = now;
    }, 1000);
    const save = setInterval(() => {
      if (live.current.playing) saveProgress();
    }, 10_000);
    const beat = setInterval(() => flushSession(), 30_000);
    return () => {
      clearInterval(id);
      clearInterval(save);
      clearInterval(beat);
    };
  }, [saveProgress, flushSession]);

  useEffect(() => {
    const onHide = () => {
      saveProgress({ beacon: true });
      flushSession(true);
    };
    const onVis = () => {
      if (document.visibilityState === "hidden") onHide();
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", onHide);
      onHide();
    };
  }, [saveProgress, flushSession]);

  // save on speed change
  useEffect(() => {
    if (readyRef.current) saveProgress();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player.playbackRate]);

  // ---- sleep timer ----
  const [sleepLabel, setSleepLabel] = useState<string | null>(null);
  const sleepAtRef = useRef<number | null>(null);
  useEffect(() => {
    const id = setInterval(() => {
      if (sleepAtRef.current && Date.now() >= sleepAtRef.current) {
        sleepAtRef.current = null;
        setSleepLabel(null);
        void player.pause();
        toast("Sleep timer: playback paused");
      }
    }, 1000);
    return () => clearInterval(id);
  }, [player]);

  function setSleep(minutes: number | "track" | null) {
    sleepEndOfTrackRef.current = minutes === "track";
    if (typeof minutes === "number") {
      sleepAtRef.current = Date.now() + minutes * 60_000;
      setSleepLabel(`${minutes}m`);
    } else {
      sleepAtRef.current = null;
      setSleepLabel(minutes === "track" ? "End" : null);
    }
  }

  // ---- Media Session (lock screen / headset controls) ----
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    ms.metadata = new MediaMetadata({
      title: currentChapter?.title || audiobook.title,
      artist: audiobook.author || "",
      album: audiobook.title,
      artwork: audiobook.hasCover
        ? [{ src: `/api/audiobooks/${audiobook.id}/cover`, sizes: "512x512" }]
        : [],
    });
    ms.setActionHandler("play", () => void player.play());
    ms.setActionHandler("pause", () => void player.pause());
    ms.setActionHandler("seekbackward", () => seekGlobal(globalRef.current - SKIP_BACK_SEC, true));
    ms.setActionHandler("seekforward", () => seekGlobal(globalRef.current + SKIP_FWD_SEC, true));
    ms.setActionHandler("previoustrack", () => goChapter(-1));
    ms.setActionHandler("nexttrack", () => goChapter(1));
    return () => {
      for (const a of ["play", "pause", "seekbackward", "seekforward", "previoustrack", "nexttrack"] as const) {
        ms.setActionHandler(a, null);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentChapter?.index, audiobook, player.play, player.pause]);

  const globalRef = useRef(0);
  globalRef.current = globalSec;

  function jumpToChapter(c: ChapterInfo, autoplay = true) {
    void loadTrack(c.trackIndex, c.startSec, autoplay);
    setTimeout(() => saveProgress(), 400);
  }
  function goChapter(delta: number) {
    if (!chapters.length) return;
    const cur = currentChapter?.index ?? 0;
    // "previous" restarts the current chapter if we're >3s into it
    if (delta < 0) {
      const chStart =
        (tracks.find((t) => t.index === currentChapter.trackIndex)?.startOffsetSec ?? 0) +
        currentChapter.startSec;
      if (globalRef.current - chStart > 3) {
        seekGlobal(chStart, true);
        return;
      }
    }
    const target = chapters[Math.max(0, Math.min(chapters.length - 1, cur + delta))];
    if (target) jumpToChapter(target);
  }

  const [chaptersOpen, setChaptersOpen] = useState(false);

  return (
    <div className="relative flex min-h-dvh w-full items-center justify-center overflow-hidden px-4 py-6">
      {/* Ambient backdrop (blurred cover art or layered mesh glow) */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        {audiobook.hasCover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/api/audiobooks/${audiobook.id}/cover`}
            alt=""
            className="h-full w-full scale-125 object-cover opacity-35 blur-3xl saturate-150"
          />
        ) : (
          <>
            <div className="absolute -left-24 -top-24 h-[28rem] w-[28rem] rounded-full bg-violet-600/25 blur-3xl" />
            <div className="absolute -bottom-24 -right-24 h-[28rem] w-[28rem] rounded-full bg-sky-500/20 blur-3xl" />
            <div className="absolute left-1/2 top-1/2 h-[24rem] w-[24rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-500/15 blur-3xl" />
          </>
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-background/40 via-background/60 to-background/85" />
      </div>

      <div className="flex w-full max-w-md flex-col gap-6 rounded-3xl border border-border/60 bg-card/70 p-6 shadow-2xl backdrop-blur-xl">
        <div className="flex items-center justify-between">
          <Button asChild variant="ghost" size="icon" className="-ms-2" aria-label="Back to library">
            <Link href="/">
              <ChevronLeft className="h-5 w-5" />
            </Link>
          </Button>
          {audiobook.linkedBook && (
            <Button asChild variant="ghost" size="sm" className="-me-2 gap-1.5 text-xs">
              <Link href={`/read/${audiobook.linkedBook.id}`}>
                <BookOpen className="h-4 w-4" />
                Read the book
              </Link>
            </Button>
          )}
        </div>

        <div className="flex flex-col items-center gap-4">
          <div className="aspect-square w-full max-w-[260px] overflow-hidden rounded-2xl bg-gradient-to-br from-violet-500/30 to-sky-500/20 shadow-lg">
            {audiobook.hasCover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`/api/audiobooks/${audiobook.id}/cover`}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center">
                <Headphones className="h-16 w-16 text-muted-foreground/60" />
              </div>
            )}
          </div>

          <div className="w-full space-y-1 text-center">
            <h1 className="text-lg font-semibold leading-snug">{audiobook.title}</h1>
            {audiobook.author && (
              <p className="text-sm text-muted-foreground">{audiobook.author}</p>
            )}
            {currentChapter && chapters.length > 1 && (
              <p className="line-clamp-1 pt-0.5 text-xs text-primary">
                {currentChapter.title}
              </p>
            )}
          </div>
        </div>

        <div dir="ltr" className="w-full space-y-2">
          <AudioPlayerProgress
            className="w-full"
            onValueCommit={() => saveProgress()}
          />
          <div className="flex items-center justify-between text-xs">
            <AudioPlayerTime />
            <AudioPlayerDuration />
          </div>
        </div>

        <div dir="ltr" className="mx-auto grid w-full max-w-[280px] grid-cols-5 items-center justify-items-center">
          <Button variant="ghost" size="icon" onClick={() => goChapter(-1)} aria-label="Previous chapter">
            <SkipBack className="h-5 w-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => seekGlobal(globalSec - SKIP_BACK_SEC, live.current.playing)}
            aria-label={`Back ${SKIP_BACK_SEC} seconds`}
          >
            <RotateCcw className="h-5 w-5" />
          </Button>
          <AudioPlayerButton size="icon" className="h-14 w-14 rounded-full [&_svg]:size-6" />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => seekGlobal(globalSec + SKIP_FWD_SEC, live.current.playing)}
            aria-label={`Forward ${SKIP_FWD_SEC} seconds`}
          >
            <RotateCw className="h-5 w-5" />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => goChapter(1)} aria-label="Next chapter">
            <SkipForward className="h-5 w-5" />
          </Button>
        </div>

        <div dir="ltr" className="grid w-full grid-cols-3 items-center">
          <div className="-ms-2 flex items-center gap-0.5 justify-self-start">
            <AudioPlayerSpeed speeds={SPEEDS} />
            <span className="text-xs tabular-nums text-muted-foreground">
              {player.playbackRate === 1 ? "1x" : `${player.playbackRate}x`}
            </span>
          </div>

          <div className="justify-self-center">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="gap-1.5 text-xs" aria-label="Sleep timer">
                  <MoonStar className="h-4 w-4" />
                  {sleepLabel ?? "Sleep"}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="center">
                {SLEEP_OPTIONS.map((m) => (
                  <DropdownMenuItem key={m} onClick={() => setSleep(m)}>
                    {m} minutes
                  </DropdownMenuItem>
                ))}
                <DropdownMenuItem onClick={() => setSleep("track")}>End of track</DropdownMenuItem>
                {sleepLabel && <DropdownMenuItem onClick={() => setSleep(null)}>Off</DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <div className="-me-2 justify-self-end">
            <Drawer open={chaptersOpen} onOpenChange={setChaptersOpen}>
              <DrawerTrigger asChild>
                <Button variant="ghost" size="sm" className="gap-1.5 text-xs">
                  <ListMusic className="h-4 w-4" />
                  Chapters
                </Button>
              </DrawerTrigger>
              <DrawerContent>
                <DrawerHeader>
                  <DrawerTitle>Chapters</DrawerTitle>
                </DrawerHeader>
                <div className="max-h-[60dvh] overflow-y-auto px-2 pb-6">
                  {chapters.map((c) => {
                    const start =
                      (tracks.find((t) => t.index === c.trackIndex)?.startOffsetSec ?? 0) + c.startSec;
                    const active = currentChapter?.index === c.index;
                    return (
                      <button
                        key={c.index}
                        type="button"
                        onClick={() => {
                          jumpToChapter(c);
                          setChaptersOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-3 text-start text-sm hover:bg-accent ${
                          active ? "font-semibold text-primary" : ""
                        }`}
                      >
                        <span className="line-clamp-1">{c.title}</span>
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                          {formatDuration(start)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </DrawerContent>
            </Drawer>
          </div>
        </div>

        <div dir="ltr" className="w-full space-y-2 border-t pt-4">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-violet-500" style={{ width: `${Math.min(100, pct)}%` }} />
          </div>
          <div className="flex justify-between text-[11px] tabular-nums text-muted-foreground">
            <span>{Math.round(pct)}% complete</span>
            <span>{formatRemaining(remaining)} left</span>
          </div>
        </div>
      </div>
    </div>
  );
}
