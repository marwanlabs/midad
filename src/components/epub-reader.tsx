"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Type,
  X,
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
import {
  cacheWordInIndexedDB,
  lookupWordOfflineAll,
  type CachedDictEntry,
} from "@/lib/dictionary-db";
import { useI18n } from "@/lib/i18n";
import { DEFAULT_TYPOGRAPHY, loadAppSettings } from "@/lib/reader-settings";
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
  // Arabic-optimized Google Fonts
  "Amiri",
  "Amiri Quran",
  "Aref Ruqaa",
  "Almarai",
  "Alexandria",
  "Baloo Bhaijaan 2",
  "Cairo",
  "Changa",
  "El Messiri",
  "Harmattan",
  "IBM Plex Sans Arabic",
  "Kufam",
  "Lalezar",
  "Lateef",
  "Lemonada",
  "Mada",
  "Markazi Text",
  "Mirza",
  "Noto Kufi Arabic",
  "Noto Naskh Arabic",
  "Noto Sans Arabic",
  "Qahiri",
  "Rakkas",
  "Readex Pro",
  "Reem Kufi",
  "Rubik",
  "Scheherazade New",
  "Tajawal",
  "Vazirmatn",
  // English / Latin Google Fonts
  "Bitter",
  "Crimson Pro",
  "DM Sans",
  "EB Garamond",
  "Fira Sans",
  "Inter",
  "Lato",
  "Libre Baskerville",
  "Literata",
  "Lora",
  "Merriweather",
  "Montserrat",
  "Newsreader",
  "Nunito",
  "Open Sans",
  "Playfair Display",
  "Plus Jakarta Sans",
  "PT Serif",
  "Roboto",
  "Roboto Slab",
  "Source Sans 3",
  "Source Serif 4",
  "Spectral",
  "Work Sans",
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
  const { t } = useI18n();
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

  // Advanced Typography & Theme settings
  const [theme, setTheme] = useState<ReaderTheme>("light");
  const [fontSize, setFontSize] = useState(DEFAULT_TYPOGRAPHY.fontSize);
  const [googleFont, setGoogleFont] = useState(DEFAULT_TYPOGRAPHY.googleFont);
  const [fontSearch, setFontSearch] = useState("");
  const [lineHeight, setLineHeight] = useState(DEFAULT_TYPOGRAPHY.lineHeight);
  const [wordSpacing, setWordSpacing] = useState(DEFAULT_TYPOGRAPHY.wordSpacing);
  const [letterSpacing, setLetterSpacing] = useState(DEFAULT_TYPOGRAPHY.letterSpacing);
  const [margin, setMargin] = useState(DEFAULT_TYPOGRAPHY.margin);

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

  // Text selection / Multi-Dictionary / Online Translation / Auto-Save / Highlight
  const [selectedText, setSelectedText] = useState("");
  const [selectedCfi, setSelectedCfi] = useState("");
  const [dictResults, setDictResults] = useState<CachedDictEntry[]>([]);
  const [dictLoading, setDictLoading] = useState(false);
  const [onlineTranslation, setOnlineTranslation] = useState<string | null>(null);
  const [translating, setTranslating] = useState(false);
  const [autoSavedId, setAutoSavedId] = useState<string | null>(null);
  const [customDef, setCustomDef] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [highlightColor, setHighlightColor] = useState<string>("yellow");

  const filteredFonts = useMemo(() => {
    const q = fontSearch.trim().toLowerCase();
    if (!q) return GOOGLE_FONTS;
    return GOOGLE_FONTS.filter((f) => f.toLowerCase().includes(q));
  }, [fontSearch]);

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
        if (typeof parsed.wordSpacing === "number") setWordSpacing(parsed.wordSpacing);
        if (typeof parsed.letterSpacing === "number") setLetterSpacing(parsed.letterSpacing);
        if (typeof parsed.margin === "number") setMargin(parsed.margin);
      }
    } catch {
      // ignore
    } finally {
      prefsLoadedRef.current = true;
    }
  }, []);

  function handleResetTypography() {
    setFontSize(DEFAULT_TYPOGRAPHY.fontSize);
    setGoogleFont(DEFAULT_TYPOGRAPHY.googleFont);
    setLineHeight(DEFAULT_TYPOGRAPHY.lineHeight);
    setWordSpacing(DEFAULT_TYPOGRAPHY.wordSpacing);
    setLetterSpacing(DEFAULT_TYPOGRAPHY.letterSpacing);
    setMargin(DEFAULT_TYPOGRAPHY.margin);
    toast.success("Typography reset to default");
  }

  // Re-apply all highlights cleanly so they never drift off words after font/layout changes
  const reapplyHighlights = useCallback((rendition: Rendition) => {
    for (const ann of annotationsRef.current) {
      const fill = HIGHLIGHT_COLORS[ann.colorCode || "yellow"] || HIGHLIGHT_COLORS.yellow;
      try {
        rendition.annotations.remove(ann.cfiRange, "highlight");
      } catch {
        // ignore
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
        // ignore
      }
    }
  }, []);

  // Apply typography, Google Font, spacing, and theme to EPUB.js rendition
  const applyRenditionStyles = useCallback(
    (rendition: Rendition, shouldReflowHighlights = true) => {
      const colors = THEME_STYLES[theme];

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
          "word-spacing": `${wordSpacing}px !important`,
          "letter-spacing": `${letterSpacing}px !important`,
          padding: `0 ${margin}px !important`,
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
            JSON.stringify({
              theme,
              fontSize,
              googleFont,
              lineHeight,
              wordSpacing,
              letterSpacing,
              margin,
            })
          );
        } catch {
          // ignore
        }
      }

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
    [theme, fontSize, googleFont, lineHeight, wordSpacing, letterSpacing, margin, reapplyHighlights]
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

        let localSavedCfi: string | null = null;
        try {
          localSavedCfi = localStorage.getItem(`maktaba-cfi-${bookId}`);
        } catch {
          // ignore
        }
        const startCfi =
          initialCfiParam || localSavedCfi || data.book.progress?.currentCfi;
        await rendition.display(startCfi || undefined);

        const nav = await book.loaded.navigation;
        if (mounted) setToc(nav.toc || []);

        reapplyHighlights(rendition);

        rendition.on("resized", () => {
          reapplyHighlights(rendition);
        });

        book.ready.then(() => book.locations.generate(1200)).catch(() => {});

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

        // Text selection -> Offline multi-dict + Online live dict (auto-cached) + Google Translate + Auto-save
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
            setAutoSavedId(null);
            setDictResults([]);
            setSelectionOpen(true);

            const firstWord = text.split(/\s+/)[0] || text;
            const wordLang: "ar" | "en" = isArabicText(text) ? "ar" : "en";

            // 1. Check local IndexedDB across ALL installed dictionaries
            setDictLoading(true);
            let localMatches = await lookupWordOfflineAll(firstWord);
            setDictResults(localMatches);

            // 2. If online and no local dictionary hit, query live dictionary API & auto-cache it offline
            if (
              localMatches.length === 0 &&
              typeof navigator !== "undefined" &&
              navigator.onLine
            ) {
              try {
                const liveRes = await fetch(
                  `/api/dictionaries/lookup?word=${encodeURIComponent(firstWord)}`
                );
                if (liveRes.ok) {
                  const liveData = await liveRes.json();
                  const fetched = (liveData.entries || []) as Array<{
                    word: string;
                    definition: string;
                    sourceLang: string;
                    targetLang: string;
                    dictionaryName: string;
                  }>;
                  if (fetched.length > 0) {
                    for (const entry of fetched) {
                      await cacheWordInIndexedDB(entry);
                    }
                    localMatches = fetched.map((e) => ({
                      ...e,
                      key: `${e.dictionaryName}::${e.word}`,
                      normalizedWord: e.word,
                    }));
                    setDictResults(localMatches);
                  }
                }
              } catch {
                // ignore
              }
            }
            setDictLoading(false);

            let resolvedMeaning = localMatches[0]?.definition || "";

            // 3. Kindle-style online Google Translate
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
                // ignore
              } finally {
                setTranslating(false);
              }
            }

            // 4. Auto-save to Vocabulary Builder respecting /settings preferences
            const appSettings = loadAppSettings();
            const shouldAutoSave =
              appSettings.autoSaveVocab &&
              (appSettings.autoSaveLanguages === "all" ||
                appSettings.autoSaveLanguages === wordLang);

            if (shouldAutoSave && resolvedMeaning) {
              try {
                const saveRes = await fetch("/api/vocabulary", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    bookId,
                    word: firstWord,
                    contextSentence: text,
                    translation: resolvedMeaning,
                    sourceLanguage: wordLang,
                    targetLanguage: isArabicText(resolvedMeaning) ? "ar" : "en",
                    source: "auto",
                  }),
                });
                if (saveRes.ok) {
                  const savedData = await saveRes.json();
                  if (savedData.item?.id) setAutoSavedId(savedData.item.id);
                }
              } catch {
                // ignore
              }
            }
          }
        );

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

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "ArrowRight") renditionRef.current?.next();
      if (e.key === "ArrowLeft") renditionRef.current?.prev();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function handleRemoveAutoSaved() {
    if (!autoSavedId) return;
    try {
      const res = await fetch(`/api/vocabulary/${autoSavedId}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setAutoSavedId(null);
      toast.success("Removed from Vocabulary Builder");
    } catch {
      toast.error("Could not remove word");
    }
  }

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
      customDef.trim() || dictResults[0]?.definition || onlineTranslation || "";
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
            aria-label={t("searchInBook")}
          >
            <Search className="h-5 w-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setTocOpen(true)}
            aria-label={t("contentsHighlights")}
          >
            <List className="h-5 w-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setTypoOpen(true)}
            aria-label={t("appearanceTypography")}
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

      {/* TOC & Highlights Drawer (Full RTL support) */}
      <Drawer open={tocOpen} onOpenChange={setTocOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>{t("contentsHighlights")}</DrawerTitle>
            <div className="mt-2 flex gap-2">
              <Button
                size="sm"
                variant={tocTab === "chapters" ? "default" : "outline"}
                onClick={() => setTocTab("chapters")}
              >
                {t("chapters")} ({toc.length})
              </Button>
              <Button
                size="sm"
                variant={tocTab === "highlights" ? "default" : "outline"}
                onClick={() => setTocTab("highlights")}
              >
                {t("highlights")} ({annotations.length})
              </Button>
            </div>
          </DrawerHeader>
          <ScrollArea className="h-[55dvh] px-4 pb-6">
            {tocTab === "chapters" ? (
              <div className="space-y-1">
                {toc.map((item, idx) => {
                  const label = item.label.trim();
                  const rtl = isArabicText(label);
                  return (
                    <button
                      key={`${item.href}-${idx}`}
                      type="button"
                      dir={rtl ? "rtl" : "ltr"}
                      onClick={() => {
                        renditionRef.current?.display(item.href);
                        setTocOpen(false);
                      }}
                      className="w-full rounded-lg px-3 py-2.5 text-start text-sm transition-colors hover:bg-accent"
                    >
                      {label}
                    </button>
                  );
                })}
                {toc.length === 0 && (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    No table of contents found in this EPUB.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {annotations.map((ann) => {
                  const rtl = isArabicText(ann.highlightedText);
                  return (
                    <div
                      key={ann.id}
                      className="flex items-start justify-between gap-2 rounded-xl border p-3"
                    >
                      <button
                        type="button"
                        dir={rtl ? "rtl" : "ltr"}
                        onClick={() => {
                          renditionRef.current?.display(ann.cfiRange);
                          setTocOpen(false);
                        }}
                        className="min-w-0 flex-1 text-start"
                      >
                        <p className="text-sm">&ldquo;{ann.highlightedText}&rdquo;</p>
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
                  );
                })}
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

      {/* Advanced Typography, Spacing, Reset & All Google Fonts Drawer */}
      <Drawer open={typoOpen} onOpenChange={setTypoOpen}>
        <DrawerContent>
          <DrawerHeader>
            <div className="flex items-center justify-between">
              <DrawerTitle>{t("appearanceTypography")}</DrawerTitle>
              <Button variant="ghost" size="sm" onClick={handleResetTypography}>
                <RotateCcw className="h-3.5 w-3.5" />
                {t("resetDefault")}
              </Button>
            </div>
            <DrawerDescription>{t("settingsSavedAuto")}</DrawerDescription>
          </DrawerHeader>
          <ScrollArea className="max-h-[72dvh] px-4 pb-8">
            <div className="space-y-5">
              {/* Reading Theme */}
              <div>
                <span className="mb-2 block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {t("readingTheme")}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(Object.keys(THEME_STYLES) as ReaderTheme[]).map((th) => (
                    <button
                      key={th}
                      type="button"
                      onClick={() => setTheme(th)}
                      className={`rounded-xl border py-2.5 text-xs font-medium transition-all ${
                        theme === th ? "ring-2 ring-primary" : ""
                      }`}
                      style={{
                        backgroundColor: THEME_STYLES[th].bg,
                        color: THEME_STYLES[th].fg,
                      }}
                    >
                      {THEME_STYLES[th].label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Searchable Google Font Picker + Any Custom Google Font */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    {t("googleFont")}
                  </span>
                  <span className="text-xs font-semibold text-primary">{googleFont}</span>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (fontSearch.trim()) {
                      setGoogleFont(fontSearch.trim());
                      toast.success(`Loaded Google Font "${fontSearch.trim()}"`);
                    }
                  }}
                  className="flex gap-2"
                >
                  <Input
                    value={fontSearch}
                    onChange={(e) => setFontSearch(e.target.value)}
                    placeholder="Search or type ANY Google Font name..."
                  />
                  <Button type="submit" size="sm" variant="secondary">
                    Load
                  </Button>
                </form>
                <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-xl border bg-muted/30 p-2">
                  {filteredFonts.map((font) => (
                    <button
                      key={font}
                      type="button"
                      onClick={() => setGoogleFont(font)}
                      className={`rounded-lg px-2.5 py-1 text-xs transition-colors ${
                        googleFont === font
                          ? "bg-primary text-primary-foreground"
                          : "bg-background hover:bg-accent"
                      }`}
                    >
                      {font}
                    </button>
                  ))}
                </div>
              </div>

              {/* Font Size */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium uppercase tracking-wider text-muted-foreground">
                    {t("fontSize")}
                  </span>
                  <span className="font-medium tabular-nums">{fontSize}%</span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => setFontSize((s) => Math.max(75, s - 10))}
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </Button>
                  <input
                    type="range"
                    min={75}
                    max={220}
                    step={5}
                    value={fontSize}
                    onChange={(e) => setFontSize(Number(e.target.value))}
                    className="flex-1 accent-primary"
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => setFontSize((s) => Math.min(220, s + 10))}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              {/* Line Spacing */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium uppercase tracking-wider text-muted-foreground">
                    {t("lineSpacing")}
                  </span>
                  <span className="font-medium tabular-nums">{lineHeight.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={1.2}
                  max={2.6}
                  step={0.1}
                  value={lineHeight}
                  onChange={(e) => setLineHeight(Number(e.target.value))}
                  className="w-full accent-primary"
                />
              </div>

              {/* Word Spacing */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium uppercase tracking-wider text-muted-foreground">
                    {t("wordSpacing")}
                  </span>
                  <span className="font-medium tabular-nums">{wordSpacing}px</span>
                </div>
                <input
                  type="range"
                  min={-2}
                  max={12}
                  step={1}
                  value={wordSpacing}
                  onChange={(e) => setWordSpacing(Number(e.target.value))}
                  className="w-full accent-primary"
                />
              </div>

              {/* Character Spacing */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium uppercase tracking-wider text-muted-foreground">
                    {t("charSpacing")}
                  </span>
                  <span className="font-medium tabular-nums">{letterSpacing}px</span>
                </div>
                <input
                  type="range"
                  min={-1}
                  max={6}
                  step={0.5}
                  value={letterSpacing}
                  onChange={(e) => setLetterSpacing(Number(e.target.value))}
                  className="w-full accent-primary"
                />
              </div>

              {/* Page Margins */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium uppercase tracking-wider text-muted-foreground">
                    {t("pageMargins")}
                  </span>
                  <span className="font-medium tabular-nums">{margin}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={48}
                  step={4}
                  value={margin}
                  onChange={(e) => setMargin(Number(e.target.value))}
                  className="w-full accent-primary"
                />
              </div>
            </div>
          </ScrollArea>
        </DrawerContent>
      </Drawer>

      {/* Local In-Book Search Drawer */}
      <Drawer open={searchOpen} onOpenChange={setSearchOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>{t("searchInBook")}</DrawerTitle>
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
              {localResults.map((hit, i) => {
                const rtl = isArabicText(hit.excerpt);
                return (
                  <button
                    key={`${hit.cfi}-${i}`}
                    type="button"
                    dir={rtl ? "rtl" : "ltr"}
                    onClick={() => {
                      renditionRef.current?.display(hit.cfi);
                      setSearchOpen(false);
                    }}
                    className="w-full rounded-xl border bg-card p-3 text-start text-sm transition-colors hover:bg-accent"
                  >
                    {hit.excerpt}
                  </button>
                );
              })}
              {!localSearching && localResults.length === 0 && (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Search for any Arabic or English word in this book.
                </p>
              )}
            </div>
          </ScrollArea>
        </DrawerContent>
      </Drawer>

      {/* Selection Drawer: Multi-Dictionary + Google Translate + Click-to-Remove Auto-Save + Highlight */}
      <Drawer open={selectionOpen} onOpenChange={setSelectionOpen}>
        <DrawerContent>
          <DrawerHeader>
            <div className="flex items-start justify-between gap-2">
              <DrawerTitle dir="auto" className="line-clamp-2">
                {selectedText}
              </DrawerTitle>
              {autoSavedId && (
                <button
                  type="button"
                  onClick={handleRemoveAutoSaved}
                  title={t("removeAutoSaved")}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-600 transition-colors hover:bg-destructive/15 hover:text-destructive dark:text-emerald-400"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>{t("autoSaved")}</span>
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
            <DrawerDescription>
              Offline &amp; live dictionary, online translation, vocabulary, and highlighting
            </DrawerDescription>
          </DrawerHeader>

          <ScrollArea className="max-h-[68dvh] px-4 pb-8">
            <div className="space-y-3">
              {/* Online Google Translate Card */}
              <div className="rounded-xl border bg-muted/40 p-3">
                <div className="mb-1 flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <Languages className="h-3.5 w-3.5" />
                    {t("onlineTranslation")}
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

              {/* Multi-Dictionary Card */}
              <div className="rounded-xl border bg-muted/40 p-3">
                <div className="mb-2 flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <BookMarked className="h-3.5 w-3.5" />
                    {t("offlineDict")}
                  </span>
                  <DictionaryManagerDialog
                    trigger={
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 text-primary hover:underline"
                      >
                        <BookA className="h-3 w-3" />
                        {t("downloadDicts")}
                      </button>
                    }
                  />
                </div>

                {dictLoading ? (
                  <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Looking up word...
                  </div>
                ) : dictResults.length > 0 ? (
                  <div className="space-y-2.5">
                    {dictResults.map((entry, idx) => (
                      <div
                        key={`${entry.dictionaryName}-${idx}`}
                        className="rounded-lg border bg-background/70 p-2.5"
                      >
                        <div className="mb-1 text-[11px] font-semibold text-primary">
                          {entry.dictionaryName}
                        </div>
                        <p className="text-sm leading-relaxed" dir="auto">
                          {entry.definition}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">
                      No dictionary entry found. Add a custom definition to save manually:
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
                  {autoSavedId ? (
                    <>
                      <Check className="h-4 w-4" />
                      {t("alsoSaveManual")}
                    </>
                  ) : (
                    <>
                      <BookMarked className="h-4 w-4" />
                      {t("saveToVocab")}
                    </>
                  )}
                </Button>
              </div>

              {/* Highlight & Note Section */}
              <div className="space-y-3 rounded-xl border p-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Highlighter className="h-3.5 w-3.5" />
                    {t("highlightColor")}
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
                  {t("saveHighlight")}
                </Button>
              </div>
            </div>
          </ScrollArea>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
