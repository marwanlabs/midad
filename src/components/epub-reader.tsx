"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import ePub, { type Book, type NavItem, type Rendition } from "epubjs";
import {
  ArrowLeft,
  BookA,
  BookMarked,
  Check,
  ChevronLeft,
  ChevronRight,
  Highlighter,
  Languages,
  List,
  Loader2,
  Minus,
  Plus,
  Search,
  Sparkles,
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
import { DictionaryManagerDialog } from "@/components/dictionary-manager-dialog";
import { lookupWordOffline, type CachedDictEntry } from "@/lib/dictionary-db";
import { isArabicText, normalizeArabic } from "@/lib/utils";

type ReaderTheme = "light" | "cream" | "sepia" | "slate" | "dark" | "oled";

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
  { label: string; bg: string; fg: string; surface: string; border: string }
> = {
  light: { label: "Light", bg: "#FFFFFF", fg: "#1A1A1A", surface: "#F8FAFC", border: "#E2E8F0" },
  cream: { label: "Cream", bg: "#FDFBF7", fg: "#2C2824", surface: "#F5F0E6", border: "#E5DEC9" },
  sepia: { label: "Sepia", bg: "#F4ECD8", fg: "#3B2F2F", surface: "#EAE0C8", border: "#D8CBB0" },
  slate: { label: "Slate", bg: "#1E293B", fg: "#E2E8F0", surface: "#0F172A", border: "#334155" },
  dark: { label: "Dark", bg: "#121212", fg: "#E5E5E5", surface: "#1E1E1E", border: "#2E2E2E" },
  oled: { label: "OLED", bg: "#000000", fg: "#D4D4D4", surface: "#0A0A0A", border: "#222222" },
};

const HIGHLIGHT_COLORS: Record<string, string> = {
  yellow: "rgba(253, 224, 71, 0.45)",
  green: "rgba(134, 239, 172, 0.45)",
  blue: "rgba(147, 197, 253, 0.45)",
  pink: "rgba(249, 168, 212, 0.45)",
};

const GOOGLE_FONTS = [
  "Amiri",
  "Cairo",
  "Noto Naskh Arabic",
  "Tajawal",
  "IBM Plex Sans Arabic",
  "Scheherazade New",
  "Readex Pro",
  "Almarai",
  "Lateef",
  "Literata",
  "Merriweather",
  "Lora",
  "Inter",
  "Crimson Pro",
  "EB Garamond",
  "Source Serif 4",
  "Roboto",
];

const PREFS_KEY = "maktaba-reader-prefs";

function injectGoogleFontLink(doc: Document | null | undefined, fontName: string) {
  if (!doc || !fontName) return;
  const id = `gfont-${fontName.replace(/\s+/g, "-").toLowerCase()}`;
  if (doc.getElementById(id)) return;
  const link = doc.createElement("link");
  link.id = id;
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(
    fontName
  ).replace(/%20/g, "+")}:wght@400;600;700&display=swap`;
  doc.head.appendChild(link);
}

export function EpubReader({ bookId }: { bookId: string }) {
  const searchParams = useSearchParams();
  const initialCfiParam = searchParams.get("cfi");

  const viewerRef = useRef<HTMLDivElement>(null);
  const bookRef = useRef<Book | null>(null);
  const renditionRef = useRef<Rendition | null>(null);
  const progressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const prefsLoadedRef = useRef(false);
  const annotationsRef = useRef<AnnotationRecord[]>([]);
  const currentCfiRef = useRef<string | null>(null);

  const [meta, setMeta] = useState<BookMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [showHud, setShowHud] = useState(true);
  const [toc, setToc] = useState<NavItem[]>([]);
  const [annotations, setAnnotations] = useState<AnnotationRecord[]>([]);
  const [progressPct, setProgressPct] = useState(0);
  const [currentLabel, setCurrentLabel] = useState("");

  // Typography settings (loaded from localStorage before saving)
  const [theme, setTheme] = useState<ReaderTheme>("light");
  const [fontSize, setFontSize] = useState(110);
  const [googleFont, setGoogleFont] = useState("Amiri");
  const [customFontInput, setCustomFontInput] = useState("");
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

  // Text selection / Dictionary / Online Translation / Highlight
  const [selectedText, setSelectedText] = useState("");
  const [selectedCfi, setSelectedCfi] = useState("");
  const [dictResult, setDictResult] = useState<CachedDictEntry | null>(null);
  const [onlineTranslation, setOnlineTranslation] = useState<string | null>(null);
  const [translating, setTranslating] = useState(false);
  const [autoSaved, setAutoSaved] = useState(false);
  const [customDef, setCustomDef] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [highlightColor, setHighlightColor] = useState<string>("yellow");

  useEffect(() => {
    annotationsRef.current = annotations;
  }, [annotations]);

  // 1. Load saved reader preferences once on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(PREFS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.theme && parsed.theme in THEME_STYLES) setTheme(parsed.theme);
        if (typeof parsed.fontSize === "number") setFontSize(parsed.fontSize);
        if (typeof parsed.googleFont === "string" && parsed.googleFont) {
          setGoogleFont(parsed.googleFont);
        }
        if (typeof parsed.lineHeight === "number") setLineHeight(parsed.lineHeight);
      }
    } catch {
      // ignore
    } finally {
      prefsLoadedRef.current = true;
    }
  }, []);

  // Helper to re-apply all highlights cleanly so they never drift off words after font/layout changes
  const reapplyHighlights = useCallback((rendition: Rendition) => {
    for (const ann of annotationsRef.current) {
      const fill = HIGHLIGHT_COLORS[ann.colorCode || "yellow"] || HIGHLIGHT_COLORS.yellow;
      try {
        rendition.annotations.remove(ann.cfiRange, "highlight");
      } catch {
        // ignore if not yet attached
      }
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
  }, []);

  // Apply typography, Google Font, and theme to EPUB.js rendition
  const applyRenditionStyles = useCallback(
    (rendition: Rendition, shouldReflowHighlights = true) => {
      const colors = THEME_STYLES[theme];

      // Inject Google Font into host document and all active iframe contents
      injectGoogleFontLink(document, googleFont);
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const contentsList = (rendition.getContents() as any) || [];
        const arr = Array.isArray(contentsList) ? contentsList : [contentsList];
        for (const c of arr) {
          injectGoogleFontLink(c?.document, googleFont);
        }
      } catch {
        // ignore
      }

      rendition.themes.default({
        body: {
          background: `${colors.bg} !important`,
          color: `${colors.fg} !important`,
          "font-family": `"${googleFont}", Georgia, serif !important`,
          "font-size": `${fontSize}% !important`,
          "line-height": `${lineHeight} !important`,
          padding: "0 12px !important",
        },
        "a, a:link, a:visited": {
          color:
            theme === "dark" || theme === "oled" || theme === "slate"
              ? "#60a5fa !important"
              : "#2563eb !important",
        },
      });

      if (prefsLoadedRef.current) {
        try {
          localStorage.setItem(
            PREFS_KEY,
            JSON.stringify({ theme, fontSize, googleFont, lineHeight })
          );
        } catch {
          // ignore
        }
      }

      // Reposition highlights after font-size / line-height reflow
      if (shouldReflowHighlights) {
        requestAnimationFrame(() => {
          setTimeout(() => {
            try {
              const cfi = currentCfiRef.current;
              if (cfi) {
                rendition.display(cfi).then(() => reapplyHighlights(rendition)).catch(() => {});
              } else {
                reapplyHighlights(rendition);
              }
            } catch {
              // ignore
            }
          }, 80);
        });
      }
    },
    [theme, fontSize, googleFont, lineHeight, reapplyHighlights]
  );

  useEffect(() => {
    if (renditionRef.current) {
      applyRenditionStyles(renditionRef.current, true);
    }
  }, [applyRenditionStyles]);

  // Debounced progress sync to PostgreSQL + immediate localStorage CFI backup
  const syncProgress = useCallback(
    (cfi: string, pct: number) => {
      currentCfiRef.current = cfi;
      try {
        localStorage.setItem(`maktaba-cfi-${bookId}`, cfi);
      } catch {
        // ignore
      }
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
      }, 800);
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
        annotationsRef.current = data.book.annotations || [];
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

        // Inject Google Font into every newly rendered chapter iframe
        rendition.hooks.content.register((contents: { document: Document }) => {
          try {
            const saved = localStorage.getItem(PREFS_KEY);
            const activeFont = saved ? JSON.parse(saved).googleFont || "Amiri" : "Amiri";
            injectGoogleFontLink(contents.document, activeFont);
          } catch {
            injectGoogleFontLink(contents.document, "Amiri");
          }
        });

        applyRenditionStyles(rendition, false);

        // Restore exact page: URL param -> localStorage CFI -> PostgreSQL progress
        let localSavedCfi: string | null = null;
        try {
          localSavedCfi = localStorage.getItem(`maktaba-cfi-${bookId}`);
        } catch {
          // ignore
        }
        const startCfi =
          initialCfiParam || localSavedCfi || data.book.progress?.currentCfi;
        await rendition.display(startCfi || undefined);

        // Load TOC
        const nav = await book.loaded.navigation;
        if (mounted) setToc(nav.toc || []);

        // Inject existing highlights
        reapplyHighlights(rendition);

        // Re-sync highlights on resize/orientation change
        rendition.on("resized", () => {
          reapplyHighlights(rendition);
        });

        // Generate locations in background for accurate percentage
        book.ready.then(() => book.locations.generate(1200)).catch(() => {});

        // Listen to location changes
        rendition.on(
          "relocated",
          (location: { start: { cfi: string; href?: string; percentage?: number } }) => {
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
          }
        );

        // Listen to text selection: offline dict + online Google Translate + auto-save to vocabulary
        rendition.on(
          "selected",
          async (cfiRange: string, contents: { window: Window }) => {
            const text = contents.window.getSelection()?.toString().trim() || "";
            if (!text) return;

            setSelectedText(text);
            setSelectedCfi(cfiRange);
            setNoteInput("");
            setCustomDef("");
            setOnlineTranslation(null);
            setAutoSaved(false);
            setSelectionOpen(true);

            const firstWord = text.split(/\s+/)[0] || text;
            const lookup = await lookupWordOffline(firstWord);
            setDictResult(lookup);

            let resolvedMeaning = lookup?.definition || "";

            // Kindle-style online Google Translate when internet is available
            if (typeof navigator !== "undefined" && navigator.onLine) {
              setTranslating(true);
              try {
                const trRes = await fetch("/api/translate", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ text }),
                });
                if (trRes.ok) {
                  const trData = await trRes.json();
                  if (trData.translatedText) {
                    setOnlineTranslation(trData.translatedText);
                    if (!resolvedMeaning) resolvedMeaning = trData.translatedText;
                  }
                }
              } catch {
                // offline or translate failed
              } finally {
                setTranslating(false);
              }
            }

            // Auto-save looked-up word to Vocabulary Builder (source: "auto")
            if (resolvedMeaning) {
              try {
                const saveRes = await fetch("/api/vocabulary", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    bookId,
                    word: firstWord,
                    contextSentence: text,
                    translation: resolvedMeaning,
                    sourceLanguage: isArabicText(text) ? "ar" : "en",
                    targetLanguage: isArabicText(resolvedMeaning) ? "ar" : "en",
                    source: "auto",
                  }),
                });
                if (saveRes.ok) setAutoSaved(true);
              } catch {
                // ignore offline save error
              }
            }
          }
        );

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

  async function handleManualSaveVocabulary() {
    const definition =
      customDef.trim() || dictResult?.definition || onlineTranslation || "";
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
          source: "manual",
        }),
      });
      if (!res.ok) throw new Error();
      toast.success("Saved to Vocabulary Builder (Manual)");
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

      {/* Typography, Multiple Themes & Any Google Font Drawer */}
      <Drawer open={typoOpen} onOpenChange={setTypoOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Appearance &amp; Typography</DrawerTitle>
            <DrawerDescription>
              All settings are saved automatically across refreshes.
            </DrawerDescription>
          </DrawerHeader>
          <ScrollArea className="max-h-[70dvh] px-4 pb-8">
            <div className="space-y-5">
              <div>
                <span className="mb-2 block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Reading Theme
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(Object.keys(THEME_STYLES) as ReaderTheme[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTheme(t)}
                      className={`rounded-xl border py-2.5 text-xs font-medium transition-all ${
                        theme === t ? "ring-2 ring-primary" : ""
                      }`}
                      style={{
                        backgroundColor: THEME_STYLES[t].bg,
                        color: THEME_STYLES[t].fg,
                      }}
                    >
                      {THEME_STYLES[t].label}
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

              <div className="space-y-2">
                <span className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Google Font
                </span>
                <select
                  value={GOOGLE_FONTS.includes(googleFont) ? googleFont : "__custom__"}
                  onChange={(e) => {
                    if (e.target.value !== "__custom__") {
                      setGoogleFont(e.target.value);
                    }
                  }}
                  className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                >
                  {GOOGLE_FONTS.map((font) => (
                    <option key={font} value={font}>
                      {font}
                    </option>
                  ))}
                  {!GOOGLE_FONTS.includes(googleFont) && (
                    <option value="__custom__">{googleFont} (Custom)</option>
                  )}
                </select>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (customFontInput.trim()) {
                      setGoogleFont(customFontInput.trim());
                      toast.success(`Loaded Google Font "${customFontInput.trim()}"`);
                      setCustomFontInput("");
                    }
                  }}
                  className="flex gap-2"
                >
                  <Input
                    value={customFontInput}
                    onChange={(e) => setCustomFontInput(e.target.value)}
                    placeholder="Or type any Google Font (e.g. Aref Ruqaa)..."
                  />
                  <Button type="submit" size="sm" variant="secondary">
                    Load
                  </Button>
                </form>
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
          </ScrollArea>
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

      {/* Selection Drawer: Offline Dictionary + Online Google Translate + Auto-Vocab + Highlight */}
      <Drawer open={selectionOpen} onOpenChange={setSelectionOpen}>
        <DrawerContent>
          <DrawerHeader>
            <div className="flex items-start justify-between gap-2">
              <DrawerTitle dir="auto" className="line-clamp-2">
                {selectedText}
              </DrawerTitle>
              {autoSaved && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  <Sparkles className="h-3 w-3" />
                  Auto-saved
                </span>
              )}
            </div>
            <DrawerDescription>
              Offline dictionary, online translation, vocabulary, and highlighting
            </DrawerDescription>
          </DrawerHeader>

          <ScrollArea className="max-h-[68dvh] px-4 pb-8">
            <div className="space-y-3">
              {/* Online Google Translate Card */}
              <div className="rounded-xl border bg-muted/40 p-3">
                <div className="mb-1 flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <Languages className="h-3.5 w-3.5" />
                    Translation (Google Translate)
                  </span>
                  {translating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                </div>
                {onlineTranslation ? (
                  <p className="text-sm font-medium" dir="auto">
                    {onlineTranslation}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {translating
                      ? "Translating..."
                      : "Connect to the internet for live translation."}
                  </p>
                )}
              </div>

              {/* Offline Dictionary Card */}
              <div className="rounded-xl border bg-muted/40 p-3">
                <div className="mb-1 flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <BookMarked className="h-3.5 w-3.5" />
                    Offline Dictionary
                  </span>
                  {dictResult ? (
                    <span>{dictResult.dictionaryName}</span>
                  ) : (
                    <DictionaryManagerDialog
                      trigger={
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 text-primary hover:underline"
                        >
                          <BookA className="h-3 w-3" />
                          Download Dictionaries
                        </button>
                      }
                    />
                  )}
                </div>
                {dictResult ? (
                  <p className="text-sm" dir="auto">
                    {dictResult.definition}
                  </p>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">
                      Not in local dictionary cache yet. Add a custom note/meaning to save manually:
                    </p>
                    <Input
                      value={customDef}
                      onChange={(e) => setCustomDef(e.target.value)}
                      placeholder="Custom definition or translation..."
                      dir="auto"
                    />
                  </div>
                )}
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={handleManualSaveVocabulary}
                  className="mt-2.5 w-full"
                >
                  {autoSaved ? (
                    <>
                      <Check className="h-4 w-4" />
                      Also Save as Manual Entry
                    </>
                  ) : (
                    <>
                      <BookMarked className="h-4 w-4" />
                      Save to Vocabulary Builder
                    </>
                  )}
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
          </ScrollArea>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
