"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import ePub, { type Book, type NavItem, type Rendition } from "epubjs";
import {
  ArrowLeft,
  BookMarked,
  ChevronLeft,
  ChevronRight,
  Highlighter,
  List,
  Loader2,
  Minus,
  Plus,
  Search,
  Trash2,
  Type,
} from "lucide-react";
import { toast } from "sonner";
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
import { lookupWordOffline, type CachedDictEntry } from "@/lib/dictionary-db";
import { isArabicText, normalizeArabic } from "@/lib/utils";

type ReaderTheme = "light" | "sepia" | "dark";

interface AnnotationRecord {
  id: string;
  cfiRange: string;
  highlightedText: string;
  noteContent: string | null;
  colorCode: string | null;
}

interface BookMeta {
  id: string;
  title: string;
  author: string | null;
  language: string;
  progress: { currentCfi: string; progressPercentage: number } | null;
  annotations: AnnotationRecord[];
}

interface LocalSearchHit {
  cfi: string;
  excerpt: string;
}

const THEME_STYLES: Record<
  ReaderTheme,
  { bg: string; fg: string; surface: string; border: string }
> = {
  light: { bg: "#FFFFFF", fg: "#1A1A1A", surface: "#F8FAFC", border: "#E2E8F0" },
  sepia: { bg: "#F4ECD8", fg: "#3B2F2F", surface: "#EAE0C8", border: "#D8CBB0" },
  dark: { bg: "#121212", fg: "#E5E5E5", surface: "#1E1E1E", border: "#2E2E2E" },
};

const HIGHLIGHT_COLORS: Record<string, string> = {
  yellow: "rgba(253, 224, 71, 0.45)",
  green: "rgba(134, 239, 172, 0.45)",
  blue: "rgba(147, 197, 253, 0.45)",
  pink: "rgba(249, 168, 212, 0.45)",
};

const FONT_OPTIONS = [
  { id: "serif", label: "Amiri / Serif", css: '"Amiri", Georgia, serif' },
  { id: "sans", label: "Inter / Sans", css: '"Inter", system-ui, sans-serif' },
  { id: "mono", label: "Monospace", css: "ui-monospace, monospace" },
];

export function EpubReader({ bookId }: { bookId: string }) {
  const searchParams = useSearchParams();
  const initialCfiParam = searchParams.get("cfi");

  const viewerRef = useRef<HTMLDivElement>(null);
  const bookRef = useRef<Book | null>(null);
  const renditionRef = useRef<Rendition | null>(null);
  const progressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const [meta, setMeta] = useState<BookMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [showHud, setShowHud] = useState(true);
  const [toc, setToc] = useState<NavItem[]>([]);
  const [annotations, setAnnotations] = useState<AnnotationRecord[]>([]);
  const [progressPct, setProgressPct] = useState(0);
  const [currentLabel, setCurrentLabel] = useState("");

  // Typography settings
  const [theme, setTheme] = useState<ReaderTheme>("light");
  const [fontSize, setFontSize] = useState(110);
  const [fontFamily, setFontFamily] = useState(FONT_OPTIONS[0].css);
  const [lineHeight, setLineHeight] = useState(1.7);

  // Drawers
  const [tocOpen, setTocOpen] = useState(false);
  const [tocTab, setTocTab] = useState<"chapters" | "highlights">("chapters");
  const [typoOpen, setTypoOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectionOpen, setSelectionOpen] = useState(false);

  // Local search
  const [localQuery, setLocalQuery] = useState("");
  const [localSearching, setLocalSearching] = useState(false);
  const [localResults, setLocalResults] = useState<LocalSearchHit[]>([]);

  // Text selection / Dictionary / Highlight
  const [selectedText, setSelectedText] = useState("");
  const [selectedCfi, setSelectedCfi] = useState("");
  const [dictResult, setDictResult] = useState<CachedDictEntry | null>(null);
  const [customDef, setCustomDef] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [highlightColor, setHighlightColor] = useState<string>("yellow");

  // Load saved reader preferences
  useEffect(() => {
    try {
      const saved = localStorage.getItem("maktaba-reader-prefs");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.theme) setTheme(parsed.theme);
        if (parsed.fontSize) setFontSize(parsed.fontSize);
        if (parsed.fontFamily) setFontFamily(parsed.fontFamily);
        if (parsed.lineHeight) setLineHeight(parsed.lineHeight);
      }
    } catch {
      // ignore
    }
  }, []);

  // Apply typography & theme to EPUB.js rendition
  const applyRenditionStyles = useCallback(
    (rendition: Rendition) => {
      const colors = THEME_STYLES[theme];
      rendition.themes.default({
        body: {
          background: `${colors.bg} !important`,
          color: `${colors.fg} !important`,
          "font-family": `${fontFamily} !important`,
          "font-size": `${fontSize}% !important`,
          "line-height": `${lineHeight} !important`,
          padding: "0 12px !important",
        },
        "a, a:link, a:visited": {
          color: theme === "dark" ? "#60a5fa !important" : "#2563eb !important",
        },
      });
      try {
        localStorage.setItem(
          "maktaba-reader-prefs",
          JSON.stringify({ theme, fontSize, fontFamily, lineHeight })
        );
      } catch {
        // ignore
      }
    },
    [theme, fontSize, fontFamily, lineHeight]
  );

  useEffect(() => {
    if (renditionRef.current) {
      applyRenditionStyles(renditionRef.current);
    }
  }, [applyRenditionStyles]);

  // Debounced progress sync to PostgreSQL
  const syncProgress = useCallback(
    (cfi: string, pct: number) => {
      if (progressTimerRef.current) clearTimeout(progressTimerRef.current);
      progressTimerRef.current = setTimeout(() => {
        fetch("/api/progress", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bookId,
            currentCfi: cfi,
            progressPercentage: pct,
          }),
        }).catch(() => {});
      }, 1200);
    },
    [bookId]
  );

  // Initialize book & EPUB.js rendition
  useEffect(() => {
    let mounted = true;

    async function init() {
      try {
        const res = await fetch(`/api/books/${bookId}`);
        if (!res.ok) throw new Error("Book not found");
        const data = (await res.json()) as { book: BookMeta };
        if (!mounted) return;

        setMeta(data.book);
        setAnnotations(data.book.annotations || []);
        if (data.book.progress) {
          setProgressPct(data.book.progress.progressPercentage);
        }

        const epubRes = await fetch(`/api/books/${bookId}/file`);
        if (!epubRes.ok) throw new Error("Failed to download EPUB");
        const arrayBuffer = await epubRes.arrayBuffer();
        if (!mounted || !viewerRef.current) return;

        const book = ePub(arrayBuffer);
        bookRef.current = book;

        const rendition = book.renderTo(viewerRef.current, {
          width: "100%",
          height: "100%",
          flow: "paginated",
          spread: "none",
        });
        renditionRef.current = rendition;

        applyRenditionStyles(rendition);

        const startCfi = initialCfiParam || data.book.progress?.currentCfi;
        await rendition.display(startCfi || undefined);

        // Load TOC
        const nav = await book.loaded.navigation;
        if (mounted) setToc(nav.toc || []);

        // Inject existing highlights
        for (const ann of data.book.annotations || []) {
          const fill = HIGHLIGHT_COLORS[ann.colorCode || "yellow"] || HIGHLIGHT_COLORS.yellow;
          try {
            rendition.annotations.highlight(
              ann.cfiRange,
              {},
              undefined,
              undefined,
              { fill, "fill-opacity": "0.45" }
            );
          } catch {
            // ignore stale CFI
          }
        }

        // Generate locations in background for accurate percentage
        book.ready.then(() => book.locations.generate(1200)).catch(() => {});

        // Listen to location changes
        rendition.on("relocated", (location: { start: { cfi: string; href?: string; percentage?: number } }) => {
          if (!mounted) return;
          const cfi = location.start.cfi;
          const pct = Math.round(
            (book.locations.length() > 0
              ? book.locations.percentageFromCfi(cfi)
              : location.start.percentage || 0) * 100
          );
          setProgressPct(pct);
          if (location.start.href) {
            const match = (nav.toc || []).find((item) =>
              location.start.href?.includes(item.href.split("#")[0])
            );
            if (match) setCurrentLabel(match.label.trim());
          }
          syncProgress(cfi, pct);
        });

        // Listen to text selection for offline dictionary & highlighting
        rendition.on("selected", async (cfiRange: string, contents: { window: Window }) => {
          const text = contents.window.getSelection()?.toString().trim() || "";
          if (!text) return;

          setSelectedText(text);
          setSelectedCfi(cfiRange);
          setNoteInput("");
          setCustomDef("");

          const firstWord = text.split(/\s+/)[0] || text;
          const lookup = await lookupWordOffline(firstWord);
          setDictResult(lookup);
          setSelectionOpen(true);
        });

        // Touch swipe inside iframe
        rendition.on("touchstart", (e: TouchEvent) => {
          touchStartXRef.current = e.changedTouches[0]?.screenX ?? null;
        });
        rendition.on("touchend", (e: TouchEvent) => {
          const startX = touchStartXRef.current;
          const endX = e.changedTouches[0]?.screenX ?? null;
          if (startX !== null && endX !== null) {
            const diff = startX - endX;
            if (Math.abs(diff) > 45) {
              if (diff > 0) rendition.next();
              else rendition.prev();
            }
          }
          touchStartXRef.current = null;
        });

        if (mounted) setLoading(false);
      } catch (err) {
        console.error(err);
        if (mounted) {
          toast.error("Failed to open EPUB");
          setLoading(false);
        }
      }
    }

    init();

    return () => {
      mounted = false;
      if (progressTimerRef.current) clearTimeout(progressTimerRef.current);
      bookRef.current?.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, initialCfiParam]);

  // Keyboard navigation
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "ArrowRight") renditionRef.current?.next();
      if (e.key === "ArrowLeft") renditionRef.current?.prev();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function handleLocalSearch(e: React.FormEvent) {
    e.preventDefault();
    const book = bookRef.current;
    const q = localQuery.trim();
    if (!book || q.length < 2) return;

    setLocalSearching(true);
    setLocalResults([]);
    try {
      const normalizedQ = normalizeArabic(q).toLowerCase();
      const hits: LocalSearchHit[] = [];
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const spineItems = (book.spine as any)?.spineItems || [];

      for (const item of spineItems) {
        await item.load(book.load.bind(book));
        const nativeResults = await item.find(q);
        for (const r of nativeResults) {
          hits.push({ cfi: r.cfi, excerpt: r.excerpt });
        }
        // Tashkeel-agnostic fallback if native find missed vocalized Arabic
        if (nativeResults.length === 0 && isArabicText(q) && item.document?.body) {
          const bodyText = item.document.body.textContent || "";
          const normBody = normalizeArabic(bodyText).toLowerCase();
          const idx = normBody.indexOf(normalizedQ);
          if (idx !== -1) {
            const snippet = bodyText.slice(Math.max(0, idx - 40), idx + 80).trim();
            hits.push({ cfi: item.href, excerpt: snippet });
          }
        }
        item.unload();
        if (hits.length >= 40) break;
      }
      setLocalResults(hits);
    } catch {
      toast.error("Local search failed");
    } finally {
      setLocalSearching(false);
    }
  }

  async function handleSaveVocabulary() {
    const definition = dictResult?.definition || customDef.trim();
    if (!selectedText || !definition) {
      toast.error("Please enter a definition before saving");
      return;
    }

    try {
      const res = await fetch("/api/vocabulary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId,
          word: selectedText.split(/\s+/)[0] || selectedText,
          contextSentence: selectedText,
          translation: definition,
          sourceLanguage: isArabicText(selectedText) ? "ar" : "en",
          targetLanguage: isArabicText(definition) ? "ar" : "en",
        }),
      });
      if (!res.ok) throw new Error();
      toast.success("Saved to Vocabulary Builder");
      setSelectionOpen(false);
    } catch {
      toast.error("Failed to save vocabulary");
    }
  }

  async function handleSaveHighlight() {
    if (!selectedCfi || !selectedText) return;
    try {
      const res = await fetch("/api/annotations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId,
          cfiRange: selectedCfi,
          highlightedText: selectedText,
          noteContent: noteInput.trim() || null,
          colorCode: highlightColor,
        }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setAnnotations((prev) => [data.annotation, ...prev]);

      const fill = HIGHLIGHT_COLORS[highlightColor] || HIGHLIGHT_COLORS.yellow;
      renditionRef.current?.annotations.highlight(
        selectedCfi,
        {},
        undefined,
        undefined,
        { fill, "fill-opacity": "0.45" }
      );

      toast.success("Highlight saved");
      setSelectionOpen(false);
    } catch {
      toast.error("Failed to save highlight");
    }
  }

  async function handleDeleteAnnotation(ann: AnnotationRecord) {
    try {
      const res = await fetch(`/api/annotations/${ann.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setAnnotations((prev) => prev.filter((a) => a.id !== ann.id));
      renditionRef.current?.annotations.remove(ann.cfiRange, "highlight");
      toast.success("Highlight removed");
    } catch {
      toast.error("Failed to remove highlight");
    }
  }

  const colors = THEME_STYLES[theme];

  return (
    <div
      className="relative flex h-dvh w-full flex-col overflow-hidden select-none"
      style={{ backgroundColor: colors.bg, color: colors.fg }}
    >
      {/* Top HUD */}
      <header
        className={`fixed inset-x-0 top-0 z-20 flex h-14 items-center justify-between border-b px-2 transition-transform duration-200 ${
          showHud ? "translate-y-0" : "-translate-y-full"
        }`}
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <div className="flex min-w-0 items-center gap-1">
          <Button asChild variant="ghost" size="icon">
            <Link href="/" aria-label="Back to library">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <h1 className="truncate text-sm font-semibold" dir="auto">
            {meta?.title || "Loading..."}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSearchOpen(true)}
            aria-label="Search in book"
          >
            <Search className="h-5 w-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setTocOpen(true)}
            aria-label="Table of contents"
          >
            <List className="h-5 w-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setTypoOpen(true)}
            aria-label="Typography settings"
          >
            <Type className="h-5 w-5" />
          </Button>
        </div>
      </header>

      {/* Main EPUB.js Canvas */}
      <div className="relative flex-1 pt-14 pb-12">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin opacity-60" />
          </div>
        )}
        <div ref={viewerRef} className="h-full w-full" />

        {/* Subtle Edge Tap Zones for Mobile Navigation */}
        <button
          type="button"
          aria-label="Previous page"
          onClick={() => renditionRef.current?.prev()}
          className="fixed left-0 top-16 bottom-14 z-10 flex w-10 items-center justify-center opacity-0 transition-opacity hover:opacity-60"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
        <button
          type="button"
          aria-label="Next page"
          onClick={() => renditionRef.current?.next()}
          className="fixed right-0 top-16 bottom-14 z-10 flex w-10 items-center justify-center opacity-0 transition-opacity hover:opacity-60"
        >
          <ChevronRight className="h-6 w-6" />
        </button>
      </div>

      {/* Bottom HUD */}
      <footer
        className={`fixed inset-x-0 bottom-0 z-20 flex h-12 items-center justify-between border-t px-4 text-xs transition-transform duration-200 ${
          showHud ? "translate-y-0" : "translate-y-full"
        }`}
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <button
          type="button"
          onClick={() => setShowHud((s) => !s)}
          className="max-w-[65%] truncate opacity-80"
          dir="auto"
        >
          {currentLabel || meta?.author || "Reading"}
        </button>
        <div className="flex items-center gap-3">
          <span className="font-medium tabular-nums">{progressPct}%</span>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => renditionRef.current?.prev()}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => renditionRef.current?.next()}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </footer>

      {/* TOC & Highlights Drawer */}
      <Drawer open={tocOpen} onOpenChange={setTocOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Contents &amp; Highlights</DrawerTitle>
            <div className="mt-2 flex gap-2">
              <Button
                size="sm"
                variant={tocTab === "chapters" ? "default" : "outline"}
                onClick={() => setTocTab("chapters")}
              >
                Chapters ({toc.length})
              </Button>
              <Button
                size="sm"
                variant={tocTab === "highlights" ? "default" : "outline"}
                onClick={() => setTocTab("highlights")}
              >
                Highlights ({annotations.length})
              </Button>
            </div>
          </DrawerHeader>
          <ScrollArea className="h-[55dvh] px-4 pb-6">
            {tocTab === "chapters" ? (
              <div className="space-y-1">
                {toc.map((item, idx) => (
                  <button
                    key={`${item.href}-${idx}`}
                    type="button"
                    onClick={() => {
                      renditionRef.current?.display(item.href);
                      setTocOpen(false);
                    }}
                    className="w-full rounded-lg px-3 py-2.5 text-left text-sm transition-colors hover:bg-accent"
                    dir="auto"
                  >
                    {item.label.trim()}
                  </button>
                ))}
                {toc.length === 0 && (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    No table of contents found in this EPUB.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {annotations.map((ann) => (
                  <div
                    key={ann.id}
                    className="flex items-start justify-between gap-2 rounded-xl border p-3"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        renditionRef.current?.display(ann.cfiRange);
                        setTocOpen(false);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="text-sm" dir="auto">
                        &ldquo;{ann.highlightedText}&rdquo;
                      </p>
                      {ann.noteContent && (
                        <p className="mt-1 text-xs text-primary" dir="auto">
                          {ann.noteContent}
                        </p>
                      )}
                    </button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                      onClick={() => handleDeleteAnnotation(ann)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                {annotations.length === 0 && (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    Select any text while reading to highlight or add a note.
                  </p>
                )}
              </div>
            )}
          </ScrollArea>
        </DrawerContent>
      </Drawer>

      {/* Typography & Theme Drawer */}
      <Drawer open={typoOpen} onOpenChange={setTypoOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Appearance &amp; Typography</DrawerTitle>
            <DrawerDescription>Customize theme, font family, and reading comfort.</DrawerDescription>
          </DrawerHeader>
          <div className="space-y-5 px-4 pb-8">
            <div>
              <span className="mb-2 block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Theme
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(["light", "sepia", "dark"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTheme(t)}
                    className={`rounded-xl border py-2.5 text-sm font-medium capitalize transition-all ${
                      theme === t ? "ring-2 ring-primary" : ""
                    }`}
                    style={{
                      backgroundColor: THEME_STYLES[t].bg,
                      color: THEME_STYLES[t].fg,
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="mb-2 block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Font Size ({fontSize}%)
              </span>
              <div className="flex items-center gap-3">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setFontSize((s) => Math.max(75, s - 10))}
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full bg-primary"
                    style={{ width: `${((fontSize - 75) / 125) * 100}%` }}
                  />
                </div>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setFontSize((s) => Math.min(200, s + 10))}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div>
              <span className="mb-2 block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Font Family
              </span>
              <div className="grid grid-cols-3 gap-2">
                {FONT_OPTIONS.map((f) => (
                  <Button
                    key={f.id}
                    size="sm"
                    variant={fontFamily === f.css ? "default" : "outline"}
                    onClick={() => setFontFamily(f.css)}
                  >
                    {f.label}
                  </Button>
                ))}
              </div>
            </div>

            <div>
              <span className="mb-2 block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Line Spacing ({lineHeight.toFixed(1)})
              </span>
              <div className="flex gap-2">
                {[1.4, 1.7, 2.0].map((lh) => (
                  <Button
                    key={lh}
                    size="sm"
                    variant={lineHeight === lh ? "default" : "outline"}
                    onClick={() => setLineHeight(lh)}
                    className="flex-1"
                  >
                    {lh === 1.4 ? "Compact" : lh === 1.7 ? "Normal" : "Relaxed"}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        </DrawerContent>
      </Drawer>

      {/* Local In-Book Search Drawer */}
      <Drawer open={searchOpen} onOpenChange={setSearchOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Search Inside Book</DrawerTitle>
            <DrawerDescription>Instant local search using EPUB.js (works offline).</DrawerDescription>
          </DrawerHeader>
          <form onSubmit={handleLocalSearch} className="flex gap-2 px-4 pb-3">
            <Input
              value={localQuery}
              onChange={(e) => setLocalQuery(e.target.value)}
              placeholder="Find word or phrase..."
              dir="auto"
              autoFocus
            />
            <Button type="submit" disabled={localSearching || localQuery.trim().length < 2}>
              {localSearching ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
            </Button>
          </form>
          <ScrollArea className="h-[50dvh] px-4 pb-6">
            <div className="space-y-2">
              {localResults.map((hit, i) => (
                <button
                  key={`${hit.cfi}-${i}`}
                  type="button"
                  onClick={() => {
                    renditionRef.current?.display(hit.cfi);
                    setSearchOpen(false);
                  }}
                  className="w-full rounded-xl border bg-card p-3 text-left text-sm transition-colors hover:bg-accent"
                  dir="auto"
                >
                  {hit.excerpt}
                </button>
              ))}
              {!localSearching && localResults.length === 0 && (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Search for any Arabic or English word in this book.
                </p>
              )}
            </div>
          </ScrollArea>
        </DrawerContent>
      </Drawer>

      {/* Selection Drawer: Offline Dictionary + Save to Vocabulary + Highlight/Note */}
      <Drawer open={selectionOpen} onOpenChange={setSelectionOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle dir="auto" className="line-clamp-2">
              {selectedText}
            </DrawerTitle>
            <DrawerDescription>
              Offline dictionary lookup, vocabulary builder, and highlighting
            </DrawerDescription>
          </DrawerHeader>

          <div className="space-y-4 px-4 pb-8">
            {/* Offline Dictionary Section */}
            <div className="rounded-xl border bg-muted/40 p-3">
              <div className="mb-1 flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span className="flex items-center gap-1">
                  <BookMarked className="h-3.5 w-3.5" />
                  Offline Dictionary
                </span>
                {dictResult && <span>{dictResult.dictionaryName}</span>}
              </div>
              {dictResult ? (
                <p className="text-sm" dir="auto">
                  {dictResult.definition}
                </p>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">
                    Not found in local StarDict cache. Enter a custom meaning to save:
                  </p>
                  <Input
                    value={customDef}
                    onChange={(e) => setCustomDef(e.target.value)}
                    placeholder="Enter definition or translation..."
                    dir="auto"
                  />
                </div>
              )}
              <Button
                size="sm"
                variant="secondary"
                onClick={handleSaveVocabulary}
                className="mt-3 w-full"
              >
                <BookMarked className="h-4 w-4" />
                Save to Vocabulary Builder
              </Button>
            </div>

            {/* Highlight & Note Section */}
            <div className="space-y-3 rounded-xl border p-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <Highlighter className="h-3.5 w-3.5" />
                  Highlight Color
                </span>
                <div className="flex gap-2">
                  {Object.entries(HIGHLIGHT_COLORS).map(([name, rgba]) => (
                    <button
                      key={name}
                      type="button"
                      aria-label={`Highlight ${name}`}
                      onClick={() => setHighlightColor(name)}
                      className={`h-7 w-7 rounded-full border-2 transition-transform ${
                        highlightColor === name
                          ? "scale-110 border-foreground"
                          : "border-transparent"
                      }`}
                      style={{ backgroundColor: rgba }}
                    />
                  ))}
                </div>
              </div>
              <Input
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Optional note for this highlight..."
                dir="auto"
              />
              <Button size="sm" onClick={handleSaveHighlight} className="w-full">
                <Highlighter className="h-4 w-4" />
                Save Highlight
              </Button>
            </div>
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
