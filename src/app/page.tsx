"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { triggerSwallowDelete } from "@/components/ui/delete-swallow-button";
import NumberFlow from "@number-flow/react";
import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  CloudDownload,
  Highlighter,
  Headphones,
  Loader2,
  Monitor,
  MoreVertical,
  Play,
  Search,
  Smartphone,
  Tablet,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { AppHeader } from "@/components/app-header";
import { HomeGlobalNotes } from "@/components/home-global-notes";
import { UploadBookDialog } from "@/components/upload-book-dialog";
import { AudiobooksSection, ContinueListeningCard } from "@/components/audiobooks-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { syncDictionariesToIndexedDB } from "@/lib/dictionary-db";
import { useI18n } from "@/lib/i18n";
import {
  DEVICE_NAME_CHANGED_EVENT,
  formatRelativeTime,
  getOrCreateDeviceIdentity,
  registerDeviceWithServer,
  type DeviceIdentity,
} from "@/lib/device-identity";
import {
  cacheBooksList,
  downloadBookOffline,
  getCachedBooksList,
  listOfflineBookIds,
  removeOfflineBook,
} from "@/lib/offline-store";

interface DeviceContinueEntry {
  deviceId: string;
  deviceName: string;
  platform: string;
  bookId: string;
  title: string;
  author: string | null;
  hasCover: boolean;
  currentCfi: string;
  progressPercentage: number;
  updatedAt: string;
}

interface ContinueReadingState {
  thisDevice: DeviceContinueEntry | null;
  otherDevices: DeviceContinueEntry[];
}

interface BookItem {
  id: string;
  title: string;
  author: string | null;
  language: string;
  hasCover: boolean;
  progress: {
    currentCfi: string;
    progressPercentage: number;
  } | null;
  annotationsCount: number;
  vocabularyCount: number;
}

const COVER_PALETTES = [
  { bg: "from-emerald-950 via-emerald-900 to-teal-950", accent: "border-amber-400/35 text-amber-200/80" },
  { bg: "from-rose-950 via-red-950 to-stone-950", accent: "border-amber-300/35 text-amber-200/80" },
  { bg: "from-indigo-950 via-slate-900 to-zinc-950", accent: "border-sky-300/35 text-sky-200/80" },
  { bg: "from-amber-950 via-stone-900 to-neutral-950", accent: "border-amber-400/40 text-amber-200/80" },
  { bg: "from-purple-950 via-fuchsia-950 to-slate-950", accent: "border-pink-300/35 text-pink-200/80" },
  { bg: "from-cyan-950 via-slate-900 to-neutral-950", accent: "border-teal-300/35 text-teal-200/80" },
];

function getCoverPalette(title: string) {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) | 0;
  }
  return COVER_PALETTES[Math.abs(hash) % COVER_PALETTES.length];
}

export default function LibraryPage() {
  const { t } = useI18n();
  const shouldReduceMotion = useReducedMotion();
  const [books, setBooks] = useState<BookItem[]>([]);
  const [device, setDevice] = useState<DeviceIdentity | null>(null);
  const [continueReading, setContinueReading] = useState<ContinueReadingState>({
    thisDevice: null,
    otherDevices: [],
  });
  const [offlineIds, setOfflineIds] = useState<Set<string>>(new Set());
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [homeTab, setHomeTab] = useState<
    "library" | "audiobooks" | "highlights" | "bookmarks"
  >("library");
  const [shelfQuery, setShelfQuery] = useState("");
  const [shelfFilter, setShelfFilter] = useState<"all" | "ar" | "en" | "offline">("all");
  const [shelfSort, setShelfSort] = useState<"recent" | "progress" | "title">("recent");

  const fetchBooks = useCallback(async () => {
    try {
      const identity = getOrCreateDeviceIdentity();
      setDevice(identity);

      const savedIds = await listOfflineBookIds();
      setOfflineIds(new Set(savedIds));

      const res = await fetch(
        `/api/books?deviceId=${encodeURIComponent(identity.deviceId)}`
      );
      if (res.ok) {
        const data = await res.json();
        const list = (data.books || []) as BookItem[];
        setBooks(list);
        if (data.continueReading) {
          setContinueReading(data.continueReading as ContinueReadingState);
        }
        await cacheBooksList(list);
        return;
      }
      throw new Error("Network error");
    } catch {
      const cached = await getCachedBooksList();
      if (cached.length > 0) {
        setBooks(
          cached.map((b) => ({
            ...b,
            annotationsCount: b.annotationsCount ?? 0,
            vocabularyCount: b.vocabularyCount ?? 0,
          }))
        );
      } else {
        toast.error("Could not load library");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    registerDeviceWithServer().catch(() => {});
    fetchBooks();
    syncDictionariesToIndexedDB().catch(() => {});

    const onDeviceNameChanged = () => {
      setDevice(getOrCreateDeviceIdentity());
    };
    window.addEventListener(DEVICE_NAME_CHANGED_EVENT, onDeviceNameChanged);
    return () => {
      window.removeEventListener(DEVICE_NAME_CHANGED_EVENT, onDeviceNameChanged);
    };
  }, [fetchBooks]);

  async function handleToggleOffline(book: BookItem) {
    if (offlineIds.has(book.id)) {
      await removeOfflineBook(book.id);
      setOfflineIds((prev) => {
        const next = new Set(prev);
        next.delete(book.id);
        return next;
      });
      toast.success(`Removed offline copy of "${book.title}"`);
      return;
    }

    setDownloadingId(book.id);
    try {
      await downloadBookOffline(book.id);
      setOfflineIds((prev) => new Set(prev).add(book.id));
      toast.success(`"${book.title}" is now ready for offline reading`);
    } catch {
      toast.error("Failed to download book for offline reading");
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleDelete(book: BookItem) {
    try {
      const res = await fetch(`/api/books/${book.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      await removeOfflineBook(book.id);
      setBooks((prev) => prev.filter((b) => b.id !== book.id));
      toast.success(`Removed "${book.title}"`);
    } catch {
      toast.error("Failed to delete book");
    }
  }

  const continueBook =
    books.find((b) => (b.progress?.progressPercentage ?? 0) > 0) || books[0] || null;

  const filteredBooks = books
    .filter((b) => {
      if (shelfFilter === "ar" && b.language !== "ar") return false;
      if (shelfFilter === "en" && b.language !== "en") return false;
      if (shelfFilter === "offline" && !offlineIds.has(b.id)) return false;
      if (shelfQuery.trim()) {
        const q = shelfQuery.trim().toLowerCase();
        const hay = `${b.title} ${b.author || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (shelfSort === "title") return a.title.localeCompare(b.title);
      if (shelfSort === "progress") {
        return (
          (b.progress?.progressPercentage ?? 0) -
          (a.progress?.progressPercentage ?? 0)
        );
      }
      return 0; // already sorted by updatedAt desc from API
    });

  return (
    <div className="min-h-dvh pb-20 md:pb-8">
      <AppHeader rightSlot={<UploadBookDialog onUploaded={fetchBooks} />} />

      <main className="mx-auto max-w-6xl px-4 py-6 md:ps-64">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {homeTab === "library"
                ? t("myLibrary")
                : homeTab === "audiobooks"
                  ? "Audiobooks"
                  : homeTab === "highlights"
                    ? "All Highlights"
                    : "All Bookmarks"}
            </h1>
            <p className="text-sm text-muted-foreground">
              {homeTab === "library" ? (
                <>
                  <NumberFlow value={books.length} className="font-medium tabular-nums" />{" "}
                  {books.length === 1 ? t("bookReady") : t("booksReady")}
                </>
              ) : homeTab === "audiobooks" ? (
                "Listen and pick up exactly where you stopped."
              ) : homeTab === "highlights" ? (
                "Search, filter, and sort your highlights across all books."
              ) : (
                "Search, filter, and jump to bookmarks across all books."
              )}
            </p>
          </div>

          <Tabs
            value={homeTab}
            onValueChange={(v) =>
              setHomeTab(v as "library" | "audiobooks" | "highlights" | "bookmarks")
            }
          >
            <TabsList>
              <TabsTrigger value="library" className="gap-1.5 text-xs">
                <BookOpen className="h-3.5 w-3.5" />
                Library
              </TabsTrigger>
              <TabsTrigger value="audiobooks" className="gap-1.5 text-xs">
                <Headphones className="h-3.5 w-3.5" />
                Audiobooks
              </TabsTrigger>
              <TabsTrigger value="highlights" className="gap-1.5 text-xs">
                <Highlighter className="h-3.5 w-3.5" />
                Highlights
              </TabsTrigger>
              <TabsTrigger value="bookmarks" className="gap-1.5 text-xs">
                <Bookmark className="h-3.5 w-3.5" />
                Bookmarks
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {homeTab === "audiobooks" ? (
          <AudiobooksSection />
        ) : homeTab !== "library" ? (
          <HomeGlobalNotes mode={homeTab} />
        ) : (
          <>
        <ContinueListeningCard />

        {/* Continue Reading Hero Section (This Device + Newer Other Devices) */}
        {!loading && (continueReading.thisDevice || continueBook) && (
          <div className="mb-6 space-y-3">
            {(() => {
              const primary = continueReading.thisDevice
                ? {
                    bookId: continueReading.thisDevice.bookId,
                    title: continueReading.thisDevice.title,
                    author: continueReading.thisDevice.author,
                    hasCover: continueReading.thisDevice.hasCover,
                    pct: Math.round(continueReading.thisDevice.progressPercentage),
                    href: `/read/${continueReading.thisDevice.bookId}`,
                  }
                : continueBook
                  ? {
                      bookId: continueBook.id,
                      title: continueBook.title,
                      author: continueBook.author,
                      hasCover: continueBook.hasCover,
                      pct: Math.round(continueBook.progress?.progressPercentage ?? 0),
                      href: `/read/${continueBook.id}`,
                    }
                  : null;

              if (!primary) return null;

              return (
                <div className="flex flex-col justify-between gap-4 rounded-2xl border bg-card p-4 shadow-xs sm:flex-row sm:items-center">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="h-16 w-12 shrink-0 overflow-hidden rounded-lg border bg-muted">
                      {primary.hasCover ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`/api/books/${primary.bookId}/cover`}
                          alt={primary.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div
                          className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${getCoverPalette(primary.title).bg} p-1 text-center text-[9px] font-serif text-white`}
                        >
                          ✦
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                          Continue Reading
                        </span>
                        {device && (
                          <Link
                            href="/settings"
                            className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                            title="Rename this device in Settings"
                          >
                            {device.platform === "tablet" ? (
                              <Tablet className="h-2.5 w-2.5" />
                            ) : device.platform === "desktop" ? (
                              <Monitor className="h-2.5 w-2.5" />
                            ) : (
                              <Smartphone className="h-2.5 w-2.5" />
                            )}
                            {device.deviceName}
                          </Link>
                        )}
                      </div>
                      <h2 className="truncate text-base font-semibold" dir="auto">
                        {primary.title}
                      </h2>
                      <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                        {primary.author && (
                          <span className="truncate" dir="auto">
                            {primary.author}
                          </span>
                        )}
                        <span>•</span>
                        <span className="font-medium tabular-nums">{primary.pct}%</span>
                      </div>
                    </div>
                  </div>
                  <Button asChild size="sm" className="shrink-0">
                    <Link href={primary.href}>
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Resume Reading
                    </Link>
                  </Button>
                </div>
              );
            })()}

            {/* Other Devices with Newer Reading Activity */}
            {continueReading.otherDevices.map((other) => (
              <div
                key={`${other.deviceId}-${other.bookId}`}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-primary/25 bg-primary/[0.03] p-3.5 shadow-xs sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="h-14 w-10 shrink-0 overflow-hidden rounded-lg border bg-muted">
                    {other.hasCover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`/api/books/${other.bookId}/cover`}
                        alt={other.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div
                        className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${getCoverPalette(other.title).bg} p-1 text-center text-[9px] font-serif text-white`}
                      >
                        ✦
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-primary">
                      {other.platform === "tablet" ? (
                        <Tablet className="h-3 w-3 shrink-0" />
                      ) : other.platform === "desktop" ? (
                        <Monitor className="h-3 w-3 shrink-0" />
                      ) : (
                        <Smartphone className="h-3 w-3 shrink-0" />
                      )}
                      <span>Continue from {other.deviceName}</span>
                      <span className="text-muted-foreground">
                        • {formatRelativeTime(other.updatedAt)}
                      </span>
                    </div>
                    <h3 className="truncate text-sm font-semibold" dir="auto">
                      {other.title}
                    </h3>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                      {other.author && (
                        <span className="truncate" dir="auto">
                          {other.author}
                        </span>
                      )}
                      <span>•</span>
                      <span className="font-medium tabular-nums">
                        {Math.round(other.progressPercentage)}%
                      </span>
                    </div>
                  </div>
                </div>
                <Button asChild size="sm" variant="secondary" className="shrink-0">
                  <Link
                    href={`/read/${other.bookId}?cfi=${encodeURIComponent(other.currentCfi)}`}
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Resume at {Math.round(other.progressPercentage)}%
                  </Link>
                </Button>
              </div>
            ))}
          </div>
        )}

        {/* Library Search, Filter & Sort Bar */}
        {!loading && books.length > 0 && (
          <div className="mb-5 flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={shelfQuery}
                onChange={(e) => setShelfQuery(e.target.value)}
                placeholder="Filter by title or author..."
                className="ps-9"
                dir="auto"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Tabs
                value={shelfFilter}
                onValueChange={(v) =>
                  setShelfFilter(v as "all" | "ar" | "en" | "offline")
                }
              >
                <TabsList>
                  <TabsTrigger value="all">All</TabsTrigger>
                  <TabsTrigger value="ar">AR</TabsTrigger>
                  <TabsTrigger value="en">EN</TabsTrigger>
                  <TabsTrigger value="offline">Offline</TabsTrigger>
                </TabsList>
              </Tabs>
              <select
                value={shelfSort}
                onChange={(e) =>
                  setShelfSort(e.target.value as "recent" | "progress" | "title")
                }
                className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
                aria-label="Sort books"
              >
                <option value="recent">Recently Read</option>
                <option value="progress">Progress</option>
                <option value="title">Title</option>
              </select>
            </div>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
          </div>
        ) : books.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-card/50 px-6 py-20 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <BookOpen className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-lg font-semibold">{t("emptyShelf")}</h2>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              {t("emptyShelfDesc")}
            </p>
            <div className="mt-5">
              <UploadBookDialog onUploaded={fetchBooks} />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredBooks.map((book, idx) => {
              const pct = Math.round(book.progress?.progressPercentage ?? 0);
              const isOfflineReady = offlineIds.has(book.id);
              const isDownloading = downloadingId === book.id;
              return (
                <motion.div
                  key={book.id}
                  data-swallow-target
                  data-book-id={book.id}
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.24,
                    delay: shouldReduceMotion ? 0 : Math.min(idx * 0.035, 0.25),
                    ease: [0.23, 1, 0.32, 1],
                  }}
                  className="group relative flex flex-col overflow-hidden rounded-2xl border bg-card shadow-xs transition-[transform,box-shadow] duration-150 ease-[var(--ease-out)] hover:shadow-lg active:scale-[0.985]"
                >
                  <Link href={`/read/${book.id}`} className="block">
                    <div className="relative aspect-[3/4] w-full overflow-hidden bg-muted">
                      {book.hasCover ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`/api/books/${book.id}/cover`}
                          alt={book.title}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        (() => {
                          const palette = getCoverPalette(book.title);
                          return (
                            <div
                              className={`relative flex h-full w-full flex-col justify-between bg-gradient-to-br ${palette.bg} p-4 text-center text-white`}
                            >
                              {/* Book Spine Highlight */}
                              <div className="pointer-events-none absolute inset-y-0 start-0 w-2 bg-gradient-to-r from-white/15 to-transparent" />
                              {/* Decorative Inner Frame */}
                              <div
                                className={`flex h-full w-full flex-col items-center justify-between rounded-lg border p-3.5 ${palette.accent}`}
                              >
                                <span className="text-[10px] tracking-[0.2em] uppercase opacity-70">
                                  ✦
                                </span>
                                <div className="my-auto space-y-2">
                                  <h4
                                    className="line-clamp-4 font-serif text-base font-bold leading-relaxed text-white sm:text-lg"
                                    dir="auto"
                                  >
                                    {book.title}
                                  </h4>
                                  {book.author && (
                                    <p
                                      className="line-clamp-2 text-[11px] opacity-80"
                                      dir="auto"
                                    >
                                      {book.author}
                                    </p>
                                  )}
                                </div>
                                <span className="text-[10px] tracking-[0.2em] uppercase opacity-60">
                                  ✦
                                </span>
                              </div>
                            </div>
                          );
                        })()
                      )}
                      <span className="absolute start-2 top-2 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white backdrop-blur-xs">
                        {book.language}
                      </span>
                      {isOfflineReady && (
                        <span
                          title="Available offline"
                          className="absolute end-2 top-2 inline-flex items-center gap-1 rounded-md bg-emerald-600/90 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Offline
                        </span>
                      )}
                    </div>
                  </Link>

                  <div className="flex flex-1 flex-col justify-between p-3">
                    <div className="flex items-start justify-between gap-1">
                      <Link href={`/read/${book.id}`} className="min-w-0 flex-1">
                        <h3
                          className="line-clamp-2 text-sm font-semibold leading-snug"
                          dir="auto"
                        >
                          {book.title}
                        </h3>
                        {book.author && (
                          <p
                            className="mt-0.5 truncate text-xs text-muted-foreground"
                            dir="auto"
                          >
                            {book.author}
                          </p>
                        )}
                      </Link>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 shrink-0"
                            aria-label="Book options"
                          >
                            {isDownloading ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <MoreVertical className="h-4 w-4" />
                            )}
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => handleToggleOffline(book)}>
                            <CloudDownload className="h-4 w-4" />
                            {isOfflineReady ? "Remove Offline Copy" : "Download for Offline"}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive"
                            onClick={() => {
                              const targetEl = document.querySelector(
                                `[data-book-id="${book.id}"]`
                              ) as HTMLElement | null;
                              triggerSwallowDelete({
                                targetEl,
                                hasBin: false,
                                onDelete: () => handleDelete(book),
                              });
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                            Delete Book
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    <div className="mt-3">
                      <div className="mb-1 flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>{pct > 0 ? `${pct}% read` : "New"}</span>
                        {book.annotationsCount > 0 && (
                          <span>{book.annotationsCount} notes</span>
                        )}
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
          </>
        )}
      </main>
    </div>
  );
}
