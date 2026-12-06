"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  Check,
  ExternalLink,
  Headphones,
  Highlighter,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DeleteSwallowButton } from "@/components/ui/delete-swallow-button";
import { Input } from "@/components/ui/input";
import { HandwritingPreview } from "@/components/reader/handwriting-canvas";
import { QuoteExportDialog } from "@/components/reader/quote-export-dialog";
import {
  DEFAULT_HIGHLIGHT_COLORS,
  fetchAndCacheGlobalSettings,
  hexToRgba,
  loadCachedGlobalSettings,
  resolveColorLabel,
  type HighlightColorDef,
} from "@/lib/reader-config";

import { formatDuration } from "@/lib/audiobook-position";

interface GlobalAnnotation {
  id: string;
  bookId: string | null;
  audiobookId?: string | null;
  cfiRange: string | null;
  timestampSec?: number | null;
  highlightedText: string;
  noteContent: string | null;
  handwrittenData: string | null;
  colorCode: string | null;
  createdAt: string;
  book: { id: string; title: string; author?: string | null } | null;
  audiobook?: { id: string; title: string; author?: string | null } | null;
}

interface GlobalBookmark {
  id: string;
  bookId: string | null;
  audiobookId?: string | null;
  cfi: string | null;
  timestampSec?: number | null;
  label?: string | null;
  chapterTitle: string | null;
  progressPercentage: number;
  createdAt: string;
  book: { id: string; title: string; author?: string | null } | null;
  audiobook?: { id: string; title: string; author?: string | null } | null;
}

interface HomeGlobalNotesProps {
  mode: "highlights" | "bookmarks";
}

export function HomeGlobalNotes({ mode }: HomeGlobalNotesProps) {
  const [annotations, setAnnotations] = useState<GlobalAnnotation[]>([]);
  const [bookmarks, setBookmarks] = useState<GlobalBookmark[]>([]);
  const [colors, setColors] = useState<HighlightColorDef[]>(DEFAULT_HIGHLIGHT_COLORS);
  const [loading, setLoading] = useState(true);

  const [query, setQuery] = useState("");
  const [editingBookmarkId, setEditingBookmarkId] = useState<string | null>(null);
  const [editingBookmarkLabel, setEditingBookmarkLabel] = useState("");
  const [bookFilter, setBookFilter] = useState<string>("all");
  const [colorFilter, setColorFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "book" | "extra">("newest");
  const [quoteExportTarget, setQuoteExportTarget] = useState<{
    text: string;
    bookTitle: string;
    bookAuthor: string | null;
    hex: string;
  } | null>(null);

  useEffect(() => {
    setColors(loadCachedGlobalSettings().highlightColors);
    fetchAndCacheGlobalSettings()
      .then((s) => setColors(s.highlightColors))
      .catch(() => {});

    let active = true;
    setLoading(true);
    Promise.all([
      fetch("/api/annotations").then((r) => (r.ok ? r.json() : { annotations: [] })),
      fetch("/api/bookmarks").then((r) => (r.ok ? r.json() : { bookmarks: [] })),
    ])
      .then(([annData, bmData]) => {
        if (!active) return;
        setAnnotations(annData.annotations || []);
        setBookmarks(bmData.bookmarks || []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const bookOptions = useMemo(() => {
    const map = new Map<string, string>();
    const list = mode === "highlights" ? annotations : bookmarks;
    for (const item of list) {
      if (item.book?.id) map.set(`book:${item.book.id}`, item.book.title);
      else if (item.audiobook?.id) map.set(`audio:${item.audiobook.id}`, `🎧 ${item.audiobook.title}`);
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [mode, annotations, bookmarks]);

  const filteredHighlights = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...annotations]
      .filter((a) => {
        const sourceKey = a.bookId ? `book:${a.bookId}` : a.audiobookId ? `audio:${a.audiobookId}` : "";
        if (bookFilter !== "all" && sourceKey !== bookFilter) return false;
        if (colorFilter !== "all" && (a.colorCode || "yellow") !== colorFilter)
          return false;
        if (!q) return true;
        const sourceTitle = a.book?.title ?? a.audiobook?.title ?? "";
        return (
          a.highlightedText.toLowerCase().includes(q) ||
          (a.noteContent || "").toLowerCase().includes(q) ||
          sourceTitle.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === "oldest") {
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        }
        if (sortBy === "book") {
          const titleA = a.book?.title ?? a.audiobook?.title ?? "";
          const titleB = b.book?.title ?? b.audiobook?.title ?? "";
          return titleA.localeCompare(titleB);
        }
        if (sortBy === "extra") {
          return (a.colorCode || "yellow").localeCompare(b.colorCode || "yellow");
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [annotations, bookFilter, colorFilter, query, sortBy]);

  const filteredBookmarks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...bookmarks]
      .filter((b) => {
        const sourceKey = b.bookId ? `book:${b.bookId}` : b.audiobookId ? `audio:${b.audiobookId}` : "";
        if (bookFilter !== "all" && sourceKey !== bookFilter) return false;
        if (!q) return true;
        const sourceTitle = b.book?.title ?? b.audiobook?.title ?? "";
        return (
          (b.label || "").toLowerCase().includes(q) ||
          (b.chapterTitle || "").toLowerCase().includes(q) ||
          sourceTitle.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === "oldest") {
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        }
        if (sortBy === "book") {
          const titleA = a.book?.title ?? a.audiobook?.title ?? "";
          const titleB = b.book?.title ?? b.audiobook?.title ?? "";
          return titleA.localeCompare(titleB);
        }
        if (sortBy === "extra") {
          return b.progressPercentage - a.progressPercentage;
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [bookmarks, bookFilter, query, sortBy]);

  async function handleDeleteAnnotation(id: string) {
    setAnnotations((prev) => prev.filter((a) => a.id !== id));
    try {
      const res = await fetch(`/api/annotations/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      toast.success("Highlight deleted");
    } catch {
      toast.error("Failed to delete highlight");
    }
  }

  async function handleDeleteBookmark(id: string) {
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
    try {
      const res = await fetch(`/api/bookmarks/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      toast.success("Bookmark removed");
    } catch {
      toast.error("Failed to remove bookmark");
    }
  }

  async function handleRenameBookmark(id: string, rawLabel: string) {
    const cleanLabel = rawLabel.trim() || null;
    setBookmarks((prev) =>
      prev.map((b) => (b.id === id ? { ...b, label: cleanLabel } : b))
    );
    setEditingBookmarkId(null);
    try {
      const res = await fetch(`/api/bookmarks/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: cleanLabel }),
      });
      if (!res.ok) throw new Error();
      toast.success(cleanLabel ? "Bookmark renamed" : "Bookmark name cleared");
    } catch {
      toast.error("Failed to rename bookmark");
    }
  }

  return (
    <div className="space-y-4">
      {/* Search, Filter & Sort Controls */}
      <div className="flex flex-col gap-2.5 rounded-2xl border bg-card p-3.5 shadow-xs">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                mode === "highlights"
                  ? "Search highlights, notes, or book titles..."
                  : "Search bookmarks, chapters, or book titles..."
              }
              className="h-9 ps-9 text-xs"
              dir="auto"
            />
          </div>

          <div className="flex gap-2">
            <select
              value={bookFilter}
              onChange={(e) => setBookFilter(e.target.value)}
              className="h-9 max-w-[12rem] rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="all">All Books</option>
              {bookOptions.map(([id, title]) => (
                <option key={id} value={id}>
                  {title}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as "newest" | "oldest" | "book" | "extra")
              }
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="book">By Book</option>
              <option value="extra">
                {mode === "highlights" ? "By Color" : "By Progress %"}
              </option>
            </select>
          </div>
        </div>

        {/* Color filter pills for Global Highlights */}
        {mode === "highlights" && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setColorFilter("all")}
              className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                colorFilter === "all"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-muted/50 hover:bg-accent"
              }`}
            >
              All Colors ({annotations.length})
            </button>
            {colors.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setColorFilter(c.id)}
                title={c.meaning}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                  colorFilter === c.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-muted/50 hover:bg-accent"
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full border border-black/15"
                  style={{ backgroundColor: c.hex }}
                />
                <span className="max-w-[8rem] truncate">{c.meaning}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : mode === "highlights" ? (
        filteredHighlights.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed py-16 text-center">
            <Highlighter className="mb-2 h-8 w-8 text-muted-foreground/60" />
            <p className="text-sm font-medium">No matching highlights</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Highlights you save across any book will appear here.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {filteredHighlights.map((ann) => {
              const colorInfo = resolveColorLabel(ann.colorCode, colors);
              const isAudio = Boolean(ann.audiobookId);
              const sourceTitle = ann.book?.title ?? ann.audiobook?.title ?? "Untitled";
              const sourceAuthor = ann.book?.author ?? ann.audiobook?.author ?? null;
              const openHref = isAudio
                ? `/listen/${ann.audiobookId}?t=${Math.floor(ann.timestampSec ?? 0)}`
                : `/read/${ann.bookId}?cfi=${encodeURIComponent(ann.cfiRange || "")}`;
              return (
                <div
                  key={ann.id}
                  data-swallow-target
                  className="flex flex-col justify-between gap-2.5 rounded-2xl border bg-card p-4 shadow-xs"
                  style={{
                    borderInlineStartWidth: "4px",
                    borderInlineStartColor: hexToRgba(colorInfo.hex, 0.9),
                  }}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="secondary" className="max-w-[70%] gap-1 truncate text-[10px]">
                        {isAudio && <Headphones className="h-3 w-3 shrink-0" />}
                        <span className="truncate">{sourceTitle}</span>
                      </Badge>
                      <span className="text-[10px] text-muted-foreground">
                        {new Date(ann.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed" dir="auto">
                      {isAudio ? ann.highlightedText : <>&ldquo;{ann.highlightedText}&rdquo;</>}
                    </p>
                    {ann.noteContent && (
                      <p className="rounded-lg bg-muted/40 px-2.5 py-1.5 text-xs text-primary" dir="auto">
                        {ann.noteContent}
                      </p>
                    )}
                    {ann.handwrittenData && (
                      <HandwritingPreview data={ann.handwrittenData} />
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t pt-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: colorInfo.hex }}
                      />
                      <span className="truncate">{colorInfo.meaning}</span>
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-primary"
                        title="Export quote as PNG"
                        onClick={() =>
                          setQuoteExportTarget({
                            text: isAudio && ann.noteContent ? ann.noteContent : ann.highlightedText,
                            bookTitle: sourceTitle,
                            bookAuthor: sourceAuthor,
                            hex: colorInfo.hex,
                          })
                        }
                      >
                        <ImageIcon className="h-3.5 w-3.5" />
                      </Button>
                      <Button asChild size="sm" variant="ghost" className="h-7 px-2 text-xs">
                        <Link href={openHref}>
                          <ExternalLink className="h-3.5 w-3.5" />
                          Open
                        </Link>
                      </Button>
                      <DeleteSwallowButton
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        iconClassName="h-3.5 w-3.5"
                        onDelete={() => handleDeleteAnnotation(ann.id)}
                        aria-label="Delete highlight"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : filteredBookmarks.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed py-16 text-center">
          <Bookmark className="mb-2 h-8 w-8 text-muted-foreground/60" />
          <p className="text-sm font-medium">No matching bookmarks</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Bookmarks you save across any book will appear here.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredBookmarks.map((bm) => {
            const isAudio = Boolean(bm.audiobookId);
            const sourceTitle = bm.book?.title ?? bm.audiobook?.title ?? "Untitled";
            const openHref = isAudio
              ? `/listen/${bm.audiobookId}?t=${Math.floor(bm.timestampSec ?? 0)}`
              : `/read/${bm.bookId}?cfi=${encodeURIComponent(bm.cfi || "")}`;
            const isEditing = editingBookmarkId === bm.id;
            return (
              <div
                key={bm.id}
                data-swallow-target
                className="flex items-center justify-between gap-3 rounded-2xl border bg-card p-4 shadow-xs"
              >
                {isEditing ? (
                  <form
                    className="flex min-w-0 flex-1 items-center gap-1.5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleRenameBookmark(bm.id, editingBookmarkLabel);
                    }}
                  >
                    <Input
                      value={editingBookmarkLabel}
                      onChange={(e) => setEditingBookmarkLabel(e.target.value)}
                      placeholder={bm.chapterTitle || "Bookmark name..."}
                      className="h-8 text-xs"
                      dir="auto"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === "Escape") setEditingBookmarkId(null);
                      }}
                    />
                    <Button
                      type="submit"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0 text-primary"
                      aria-label="Save name"
                    >
                      <Check className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0 text-muted-foreground"
                      onClick={() => setEditingBookmarkId(null)}
                      aria-label="Cancel"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </form>
                ) : (
                  <>
                    <Link href={openHref} className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <Bookmark className="h-4 w-4 shrink-0 fill-amber-500 text-amber-500" />
                        <span className="truncate text-sm font-semibold" dir="auto">
                          {bm.label || bm.chapterTitle || (isAudio ? "Audio Bookmark" : "Bookmarked Page")}
                        </span>
                      </div>
                      <p className="flex items-center gap-1 truncate text-xs text-muted-foreground" dir="auto">
                        {isAudio && <Headphones className="h-3 w-3 shrink-0" />}
                        <span className="truncate">{sourceTitle}</span>
                        {bm.label && bm.chapterTitle && (
                          <span className="truncate opacity-75">· {bm.chapterTitle}</span>
                        )}
                      </p>
                      <div className="flex items-center gap-2 pt-0.5 text-[11px] text-muted-foreground">
                        {isAudio && bm.timestampSec != null ? (
                          <Badge variant="secondary" className="text-[10px] tabular-nums">
                            {formatDuration(bm.timestampSec)}
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="text-[10px] tabular-nums">
                            {Math.round(bm.progressPercentage)}%
                          </Badge>
                        )}
                        <span>{new Date(bm.createdAt).toLocaleDateString()}</span>
                      </div>
                    </Link>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-muted-foreground hover:text-primary"
                        onClick={() => {
                          setEditingBookmarkId(bm.id);
                          setEditingBookmarkLabel(bm.label || "");
                        }}
                        aria-label="Rename bookmark"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <DeleteSwallowButton
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                        onDelete={() => handleDeleteBookmark(bm.id)}
                        aria-label="Delete bookmark"
                      />
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      <QuoteExportDialog
        open={Boolean(quoteExportTarget)}
        onOpenChange={(open) => {
          if (!open) setQuoteExportTarget(null);
        }}
        quote={quoteExportTarget?.text || ""}
        bookTitle={quoteExportTarget?.bookTitle || "Book"}
        bookAuthor={quoteExportTarget?.bookAuthor ?? null}
        googleFont="Amiri"
        highlightHex={quoteExportTarget?.hex}
      />
    </div>
  );
}
