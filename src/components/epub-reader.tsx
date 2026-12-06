"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import NumberFlow from "@number-flow/react";
import { animate, useMotionValue } from "motion/react";
import {
  PageCurlOverlay,
  captureEpubPageSnapshot,
  type EpubPageSnapshot,
} from "@/components/page-curl-overlay";
import {
  ColorLegendDrawer,
  ColorLegendTrigger,
} from "@/components/reader/color-legend-drawer";
import {
  LocationTimelineStrip,
  LocationTimelineTrack,
  loadTimelineHistory,
  saveTimelineHistory,
  type DeviceTimelineMarker,
  type TimelineEntry,
} from "@/components/reader/location-timeline";
import { PageFlipGrid } from "@/components/reader/page-flip-grid";
import { QuoteExportDialog } from "@/components/reader/quote-export-dialog";
import { ReadingClock } from "@/components/reader/reading-clock";
import {
  HandwritingCanvas,
  HandwritingPreview,
} from "@/components/reader/handwriting-canvas";
import { NoteEditorDrawer } from "@/components/reader/note-editor-drawer";
import { useVoiceDictation } from "@/components/reader/use-voice-dictation";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  DEFAULT_USER_READER_SETTINGS,
  EMPTY_BOOK_READER_SETTINGS,
  cacheBookSettings,
  fetchAndCacheGlobalSettings,
  hexToRgba,
  loadCachedBookSettings,
  loadCachedGlobalSettings,
  resolveBookConfig,
  resolveColorHex,
  resolveColorLabel,
  saveBookSettings,
  saveGlobalSettings,
  type BookReaderSettings,
  type UserReaderSettings,
} from "@/lib/reader-config";
import ePub, { type Book, type NavItem, type Rendition } from "epubjs";
import {
  ArrowLeft,
  BookA,
  Bookmark,
  BookMarked,
  Bot,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Highlighter,
  Image as ImageIcon,
  Languages,
  LayoutGrid,
  List,
  Loader2,
  Mic,
  Minus,
  Palette,
  Pencil,
  PenTool,
  Plus,
  RotateCcw,
  Search,
  Monitor,
  Smartphone,
  Square,
  Tablet,
  Sparkles,
  Type,
  Undo2,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { DeleteSwallowButton } from "@/components/ui/delete-swallow-button";
import { Badge } from "@/components/ui/badge";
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
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DictionaryManagerDialog } from "@/components/dictionary-manager-dialog";
import { useAppTheme } from "@/components/theme-provider";
import {
  cacheWordInIndexedDB,
  lookupWordOfflineAll,
  type CachedDictEntry,
} from "@/lib/dictionary-db";
import {
  cacheBookAnnotations,
  enqueueSync,
  getCachedBook,
  getCachedBookAnnotations,
  getOfflineEpub,
  saveEpubOffline,
} from "@/lib/offline-store";
import { useI18n } from "@/lib/i18n";
import {
  isFootnoteLink,
  resolveFootnoteFromBook,
  type ResolvedFootnote,
} from "@/lib/epub-footnotes";
import {
  applyDomHighlightsToRendition,
  clearDomHighlightsFromRendition,
  toFallbackChapterCfi,
} from "@/lib/epub-highlights";
import { DEFAULT_TYPOGRAPHY, loadAppSettings } from "@/lib/reader-settings";
import { getOrCreateDeviceIdentity } from "@/lib/device-identity";
import { isArabicText, normalizeArabic } from "@/lib/utils";

type ReaderTheme =
  | "light"
  | "cream"
  | "sepia"
  | "catppuccin-latte"
  | "slate"
  | "dark"
  | "oled"
  | "dracula"
  | "catppuccin-mocha"
  | "nord"
  | "gruvbox"
  | "solarized-dark"
  | "rose-pine";

interface AnnotationRecord {
  id: string;
  cfiRange: string;
  highlightedText: string;
  noteContent: string | null;
  handwrittenData?: string | null;
  noteMode?: string | null;
  colorCode: string | null;
}

interface DeviceProgressRecord {
  deviceId: string;
  deviceName: string;
  platform: string;
  currentCfi: string;
  progressPercentage: number;
  updatedAt: string;
}

interface BookMeta {
  id: string;
  title: string;
  author: string | null;
  language: string;
  progress: { currentCfi: string; progressPercentage: number } | null;
  deviceProgresses?: DeviceProgressRecord[];
  annotations: AnnotationRecord[];
  bookSettings?: BookReaderSettings | null;
}

interface LocalSearchHit {
  cfi: string;
  excerpt: string;
  chapterTitle: string | null;
  locationPct: number | null;
}

interface BookmarkRecord {
  id: string;
  cfi: string;
  label?: string | null;
  chapterTitle: string | null;
  progressPercentage: number;
  createdAt: string;
}

interface GoogleFontItem {
  family: string;
  category: string;
  subsets: string[];
}

const THEME_STYLES: Record<
  ReaderTheme,
  { label: string; bg: string; fg: string; surface: string; border: string; isDark: boolean }
> = {
  light: { label: "Light", bg: "#FFFFFF", fg: "#1A1A1A", surface: "#F8FAFC", border: "#E2E8F0", isDark: false },
  cream: { label: "Cream", bg: "#FDFBF7", fg: "#2C2824", surface: "#F5F0E6", border: "#E5DEC9", isDark: false },
  sepia: { label: "Sepia", bg: "#F4ECD8", fg: "#3B2F2F", surface: "#EAE0C8", border: "#D8CBB0", isDark: false },
  "catppuccin-latte": { label: "Catppuccin Latte", bg: "#EFF1F5", fg: "#4C4F69", surface: "#E6E9EF", border: "#CCD0DA", isDark: false },
  slate: { label: "Slate", bg: "#1E293B", fg: "#E2E8F0", surface: "#0F172A", border: "#334155", isDark: true },
  dark: { label: "Dark", bg: "#121212", fg: "#E5E5E5", surface: "#1E1E1E", border: "#2E2E2E", isDark: true },
  oled: { label: "OLED", bg: "#000000", fg: "#D4D4D4", surface: "#0A0A0A", border: "#222222", isDark: true },
  dracula: { label: "Dracula", bg: "#282A36", fg: "#F8F8F2", surface: "#21222C", border: "#44475A", isDark: true },
  "catppuccin-mocha": { label: "Catppuccin Mocha", bg: "#1E1E2E", fg: "#CDD6F4", surface: "#181825", border: "#45475A", isDark: true },
  nord: { label: "Nord", bg: "#2E3440", fg: "#ECEFF4", surface: "#272C36", border: "#434C5E", isDark: true },
  gruvbox: { label: "Gruvbox", bg: "#282828", fg: "#EBDBB2", surface: "#1D2021", border: "#504945", isDark: true },
  "solarized-dark": { label: "Solarized", bg: "#002B36", fg: "#EEE8D5", surface: "#073642", border: "#174C59", isDark: true },
  "rose-pine": { label: "Rosé Pine", bg: "#191724", fg: "#E0DEF4", surface: "#1F1D2E", border: "#403D52", isDark: true },
};

const HIGHLIGHT_COLORS: Record<string, string> = {
  yellow: "rgba(253, 224, 71, 0.45)",
  green: "rgba(134, 239, 172, 0.45)",
  blue: "rgba(147, 197, 253, 0.45)",
  pink: "rgba(249, 168, 212, 0.45)",
};

const PREFS_KEY = "maktaba-reader-prefs";

const ARABIC_FONT_PREVIEW = "اقرأ باسم ربك الذي خلق — القراءة غذاء الروح";
const ENGLISH_FONT_PREVIEW = "The quick brown fox jumps over the lazy dog";

type PageTurnStyle = "flip" | "slide" | "none";

type ProgressDisplayMode =
  | "percent"
  | "location"
  | "chapter-pages"
  | "time-chapter"
  | "time-book"
  | "none";

const PROGRESS_MODE_ORDER: ProgressDisplayMode[] = [
  "percent",
  "location",
  "chapter-pages",
  "time-chapter",
  "time-book",
  "none",
];

interface ReadingMetrics {
  currentLocation: number;
  totalLocations: number;
  chapterPage: number;
  chapterTotal: number;
}

function formatRemainingMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return "< 1m";
  if (minutes < 1) return "< 1m";
  const rounded = Math.round(minutes);
  if (rounded < 60) return `${rounded}m`;
  const hrs = Math.floor(rounded / 60);
  const mins = rounded % 60;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

interface SavedPrefs {
  theme: ReaderTheme;
  fontSize: number;
  googleFont: string;
  lineHeight: number;
  wordSpacing: number;
  letterSpacing: number;
  margin: number;
  flow: "paginated" | "scrolled-doc";
  pageTurnStyle: PageTurnStyle;
  progressDisplay: ProgressDisplayMode;
}

function readSavedPrefsSync(): SavedPrefs {
  const defaults: SavedPrefs = {
    theme: "oled",
    fontSize: DEFAULT_TYPOGRAPHY.fontSize,
    googleFont: DEFAULT_TYPOGRAPHY.googleFont,
    lineHeight: DEFAULT_TYPOGRAPHY.lineHeight,
    wordSpacing: DEFAULT_TYPOGRAPHY.wordSpacing,
    letterSpacing: DEFAULT_TYPOGRAPHY.letterSpacing,
    margin: DEFAULT_TYPOGRAPHY.margin,
    flow: "paginated",
    pageTurnStyle: "flip",
    progressDisplay: "percent",
  };
  if (typeof window === "undefined") return defaults;
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return defaults;
    const p = JSON.parse(raw);
    return {
      theme: p.theme && p.theme in THEME_STYLES ? p.theme : defaults.theme,
      fontSize: typeof p.fontSize === "number" ? p.fontSize : defaults.fontSize,
      googleFont: typeof p.googleFont === "string" && p.googleFont ? p.googleFont : defaults.googleFont,
      lineHeight: typeof p.lineHeight === "number" ? p.lineHeight : defaults.lineHeight,
      wordSpacing: typeof p.wordSpacing === "number" ? p.wordSpacing : defaults.wordSpacing,
      letterSpacing: typeof p.letterSpacing === "number" ? p.letterSpacing : defaults.letterSpacing,
      margin: typeof p.margin === "number" ? p.margin : defaults.margin,
      flow: p.flow === "scrolled-doc" ? "scrolled-doc" : "paginated",
      pageTurnStyle:
        p.pageTurnStyle === "slide" || p.pageTurnStyle === "none"
          ? p.pageTurnStyle
          : "flip",
      progressDisplay: PROGRESS_MODE_ORDER.includes(p.progressDisplay)
        ? p.progressDisplay
        : "percent",
    };
  } catch {
    return defaults;
  }
}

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

/**
 * Injects deep theme, typography, selection, and RTL styles directly into an EPUB iframe document
 * so there is ZERO white flash and selected text never turns white-on-white.
 */
function injectEpubDocumentStyles(
  doc: Document | null | undefined,
  prefs: SavedPrefs,
  isRtlBook: boolean
) {
  if (!doc) return;
  const colors = THEME_STYLES[prefs.theme];
  injectGoogleFontLink(doc, prefs.googleFont);

  if (isRtlBook) {
    doc.documentElement.setAttribute("dir", "rtl");
    doc.body?.setAttribute("dir", "rtl");
  }

  let styleEl = doc.getElementById("maktaba-theme-style") as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = doc.createElement("style");
    styleEl.id = "maktaba-theme-style";
    doc.head.appendChild(styleEl);
  }

  // Detect short title/author/dedication pages (<= 3 short blocks, no long paragraphs)
  // so they vertically center cleanly like Kindle
  const bodyTextLen = (doc.body?.textContent || "").trim().length;
  const blockCount = doc.body?.querySelectorAll("p, h1, h2, h3, h4, div").length || 0;
  const isShortTitlePage = bodyTextLen > 0 && bodyTextLen < 180 && blockCount <= 5;

  styleEl.textContent = `
    html {
      height: 100% !important;
      background-color: ${colors.bg} !important;
    }
    body {
      min-height: 100% !important;
      background-color: ${colors.bg} !important;
      color: ${colors.fg} !important;
      font-family: "${prefs.googleFont}", Georgia, serif !important;
      font-size: ${prefs.fontSize}% !important;
      line-height: ${prefs.lineHeight} !important;
      word-spacing: ${prefs.wordSpacing}px !important;
      letter-spacing: ${prefs.letterSpacing}px !important;
      padding-left: ${prefs.margin}px !important;
      padding-right: ${prefs.margin}px !important;
      ${isRtlBook ? "direction: rtl !important;" : ""}
      ${
        isShortTitlePage
          ? "display: flex !important; flex-direction: column !important; justify-content: center !important; align-items: center !important; text-align: center !important; height: 100% !important; min-height: 100% !important; box-sizing: border-box !important; margin-top: 0 !important; margin-bottom: 0 !important; padding-top: 0 !important; padding-bottom: 0 !important;"
          : ""
      }
    }
    ${
      isShortTitlePage
        ? `
    body > *, body section, body div, body h1, body h2, body h3, body h4, body p {
      margin-top: 0 !important;
      margin-bottom: 0.5em !important;
      padding-top: 0 !important;
      padding-bottom: 0 !important;
      text-align: center !important;
    }
    body > *:last-child, body section:last-child, body h1:last-child, body p:last-child {
      margin-bottom: 0 !important;
    }
    `
        : ""
    }
    body *:not(mark[data-midad-ann-id]) {
      background-color: transparent !important;
      color: inherit !important;
    }
    a, a:link, a:visited {
      color: ${colors.isDark ? "#60a5fa" : "#2563eb"} !important;
    }
    sup a, a[role="doc-noteref"] {
      padding: 0 3px !important;
      border-radius: 4px !important;
      text-decoration: underline dotted !important;
      font-weight: 600 !important;
    }
    ::selection {
      background: ${colors.isDark ? "rgba(96, 165, 250, 0.35)" : "rgba(37, 99, 235, 0.22)"} !important;
      color: ${colors.fg} !important;
    }
  `;
}

export function EpubReader({ bookId }: { bookId: string }) {
  const { t } = useI18n();
  const { theme: appTheme } = useAppTheme();
  const searchParams = useSearchParams();
  const initialCfiParam = searchParams.get("cfi");

  const viewerRef = useRef<HTMLDivElement>(null);
  const bookRef = useRef<Book | null>(null);
  const renditionRef = useRef<Rendition | null>(null);
  const progressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const annotationsRef = useRef<AnnotationRecord[]>([]);
  const currentCfiRef = useRef<string | null>(null);
  const isRtlBookRef = useRef(false);
  const searchReqIdRef = useRef(0);

  // Initialize from localStorage on client mount (fixes SSR hydration mismatch on top/bottom HUD bars)
  const [prefs, setPrefs] = useState<SavedPrefs>(() => readSavedPrefsSync());
  const prefsRef = useRef<SavedPrefs>(prefs);
  const hydratedRef = useRef(false);

  useEffect(() => {
    const saved = readSavedPrefsSync();
    // If user hasn't explicitly saved a reader theme yet, inherit the app-wide theme
    const hasSavedPrefs = Boolean(localStorage.getItem(PREFS_KEY));
    if (!hasSavedPrefs && appTheme in THEME_STYLES) {
      saved.theme = appTheme as ReaderTheme;
    }
    setPrefs(saved);
    prefsRef.current = saved;
    hydratedRef.current = true;
  }, [appTheme]);

  const [meta, setMeta] = useState<BookMeta | null>(null);
  const [isRtlBook, setIsRtlBook] = useState(false);
  const [viewerReady, setViewerReady] = useState(false);
  const [pageAnim, setPageAnim] = useState<"left" | "right" | null>(null);
  const [flipState, setFlipState] = useState<{
    spine: "left" | "right";
    direction: "next" | "prev";
    snapshot: EpubPageSnapshot | null;
  } | null>(null);
  const flipSpineRef = useRef<"left" | "right">("left");
  const curlProgress = useMotionValue(0);
  const flipAnimatingRef = useRef(false);
  const [showHud, setShowHud] = useState(false);
  const showHudRef = useRef(false);
  showHudRef.current = showHud;
  const hudWheelTsRef = useRef(0);
  const hudSwipeRef = useRef<{ x: number; y: number; swiped: boolean } | null>(null);
  const [toc, setToc] = useState<NavItem[]>([]);
  const [annotations, setAnnotations] = useState<AnnotationRecord[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [editingBookmarkId, setEditingBookmarkId] = useState<string | null>(null);
  const [editingBookmarkLabel, setEditingBookmarkLabel] = useState("");
  const [highlightFilter, setHighlightFilter] = useState<string>("all");
  const [highlightSort, setHighlightSort] = useState<"newest" | "oldest" | "color">("newest");
  const [progressPct, setProgressPct] = useState(0);
  const progressPctRef = useRef(0);
  const [readingMetrics, setReadingMetrics] = useState<ReadingMetrics>({
    currentLocation: 0,
    totalLocations: 0,
    chapterPage: 0,
    chapterTotal: 0,
  });
  const lastPageTurnTsRef = useRef<number | null>(null);
  const pageTurnSecHistoryRef = useRef<number[]>([]);
  const [secPerPage, setSecPerPage] = useState(50);
  const [currentLabel, setCurrentLabel] = useState("");
  const currentLabelRef = useRef("");
  const [timelineHistory, setTimelineHistory] = useState<TimelineEntry[]>([]);
  const [otherDevices, setOtherDevices] = useState<DeviceTimelineMarker[]>([]);
  const [remoteSyncPrompt, setRemoteSyncPrompt] = useState<{
    remoteCfi: string;
    remotePct: number;
    localPct: number;
    deviceName: string;
    platform: string;
  } | null>(null);

  // Drawers
  const [tocOpen, setTocOpen] = useState(false);
  const [tocTab, setTocTab] = useState<"chapters" | "highlights" | "bookmarks">("chapters");
  const [typoOpen, setTypoOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectionOpen, setSelectionOpen] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [pageFlipOpen, setPageFlipOpen] = useState(false);
  const [quoteExportTarget, setQuoteExportTarget] = useState<{
    text: string;
    hex?: string;
  } | null>(null);
  const [editingAnnotation, setEditingAnnotation] =
    useState<AnnotationRecord | null>(null);
  const [handwritingInput, setHandwritingInput] = useState<string | null>(null);
  const [selectionNoteMode, setSelectionNoteMode] = useState<"text" | "handwritten">(
    "text"
  );
  const [aiExplanation, setAiExplanation] = useState<string | null>(null);
  const [explainingAi, setExplainingAi] = useState(false);
  const [improvingNote, setImprovingNote] = useState(false);
  const [activeFootnote, setActiveFootnote] = useState<ResolvedFootnote | null>(null);

  const selectionDictation = useVoiceDictation((transcript) => {
    setNoteInput((prev) =>
      prev.trim() ? `${prev.trim()} ${transcript}` : transcript
    );
  });

  // Global & Per-Book Reader Settings (PostgreSQL + localStorage cache)
  const [globalSettings, setGlobalSettings] = useState<UserReaderSettings>(
    DEFAULT_USER_READER_SETTINGS
  );
  const [bookSettings, setBookSettings] = useState<BookReaderSettings>(
    EMPTY_BOOK_READER_SETTINGS
  );
  const resolvedConfig = useMemo(
    () => resolveBookConfig(globalSettings, bookSettings),
    [globalSettings, bookSettings]
  );
  const resolvedConfigRef = useRef(resolvedConfig);
  useEffect(() => {
    resolvedConfigRef.current = resolvedConfig;
  }, [resolvedConfig]);

  useEffect(() => {
    setGlobalSettings(loadCachedGlobalSettings());
    setBookSettings(loadCachedBookSettings(bookId));
    setTimelineHistory(loadTimelineHistory(bookId));
    fetchAndCacheGlobalSettings().then(setGlobalSettings).catch(() => {});
  }, [bookId]);

  // Keep timelineHistory trimmed to the user's configured maxRecentLocations
  useEffect(() => {
    const limit = resolvedConfig.maxRecentLocations;
    setTimelineHistory((prev) => {
      if (prev.length <= limit) return prev;
      const trimmed = prev.slice(0, limit);
      saveTimelineHistory(bookId, trimmed);
      return trimmed;
    });
  }, [bookId, resolvedConfig.maxRecentLocations]);

  const pushTimelinePoint = useCallback(
    (cfi: string, pct: number, chapterLabel?: string) => {
      if (!cfi) return;
      const book = bookRef.current;
      let resolvedPct = pct;
      if (book && book.locations.length() > 0) {
        const computed = Math.round(book.locations.percentageFromCfi(cfi) * 100);
        if (Number.isFinite(computed)) resolvedPct = computed;
      }
      setTimelineHistory((prev) => {
        if (prev[0] && Math.abs(prev[0].pct - resolvedPct) <= 1) return prev;
        const filtered = prev.filter((item) => Math.abs(item.pct - resolvedPct) > 1);
        const limit = resolvedConfigRef.current.maxRecentLocations;
        const next: TimelineEntry[] = [
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            cfi,
            pct: resolvedPct,
            chapterLabel: chapterLabel || undefined,
            timestamp: Date.now(),
          },
          ...filtered,
        ].slice(0, limit);
        saveTimelineHistory(bookId, next);
        return next;
      });
    },
    [bookId]
  );

  const handleTimelineJump = useCallback(
    (targetCfi: string, targetPct: number, label?: string) => {
      if (currentCfiRef.current && currentCfiRef.current !== targetCfi) {
        pushTimelinePoint(
          currentCfiRef.current,
          progressPctRef.current,
          currentLabelRef.current
        );
      }
      currentCfiRef.current = targetCfi;
      progressPctRef.current = targetPct;
      setProgressPct(targetPct);
      void renditionRef.current?.display(targetCfi).catch(() => {});
      if (label) {
        toast.success(`Jumped to ${label} (${targetPct}%)`);
      }
    },
    [pushTimelinePoint]
  );

  const handleUpdateGlobalSettings = useCallback((next: UserReaderSettings) => {
    setGlobalSettings(next);
    void saveGlobalSettings(next);
  }, []);

  const handleUpdateBookSettings = useCallback(
    (next: BookReaderSettings) => {
      setBookSettings(next);
      void saveBookSettings(bookId, next);
    },
    [bookId]
  );

  // Full Google Fonts Catalog
  const [fontSearch, setFontSearch] = useState("");
  const [fontSubset, setFontSubset] = useState<"all" | "arabic" | "latin">("all");
  const fontSubsetInitializedRef = useRef(false);
  const [hoveredFont, setHoveredFont] = useState<string | null>(null);
  const [fontCatalog, setFontCatalog] = useState<GoogleFontItem[]>([]);
  const [fontsLoading, setFontsLoading] = useState(false);
  const [totalFontsCount, setTotalFontsCount] = useState<number>(0);

  // Local Live Search
  const [localQuery, setLocalQuery] = useState("");
  const [localSearching, setLocalSearching] = useState(false);
  const [localResults, setLocalResults] = useState<LocalSearchHit[]>([]);

  // Selection / Multi-Dictionary / Online Translation / Auto-Save / Highlight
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

  useEffect(() => {
    prefsRef.current = prefs;
    if (!hydratedRef.current) return;
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [prefs]);

  useEffect(() => {
    annotationsRef.current = annotations;
  }, [annotations]);

  useEffect(() => {
    isRtlBookRef.current = isRtlBook;
  }, [isRtlBook]);

  // Auto-select Arabic or Latin font subset matching the current book when opening Typography
  useEffect(() => {
    if (!typoOpen || fontSubsetInitializedRef.current) return;
    fontSubsetInitializedRef.current = true;
    setFontSubset(isRtlBook ? "arabic" : "latin");
  }, [typoOpen, isRtlBook]);

  // Live Google Fonts catalog search
  useEffect(() => {
    if (!typoOpen) return;
    const controller = new AbortController();
    setFontsLoading(true);
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          q: fontSearch.trim(),
          subset: fontSubset,
          limit: "60",
        });
        const res = await fetch(`/api/fonts?${params.toString()}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = await res.json();
          setFontCatalog(data.fonts || []);
          setTotalFontsCount(data.totalCatalog || 0);
        }
      } catch {
        // ignore abort
      } finally {
        if (!controller.signal.aborted) setFontsLoading(false);
      }
    }, 200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [typoOpen, fontSearch, fontSubset]);

  const useArabicFontPreview =
    fontSubset === "arabic" || (fontSubset === "all" && isRtlBook);
  const fontPreviewSample = useArabicFontPreview
    ? ARABIC_FONT_PREVIEW
    : ENGLISH_FONT_PREVIEW;

  // Batch-load lightweight (&text= subsetted) Google Fonts for visible picker rows + selected font
  useEffect(() => {
    if (!typoOpen) return;
    const families = new Set<string>();
    if (prefs.googleFont) families.add(prefs.googleFont);
    if (hoveredFont) families.add(hoveredFont);
    for (const f of fontCatalog.slice(0, 24)) {
      families.add(f.family);
    }
    if (families.size === 0) return;

    const familyParams = Array.from(families)
      .map((f) => `family=${encodeURIComponent(f).replace(/%20/g, "+")}`)
      .join("&");
    const href = `https://fonts.googleapis.com/css2?${familyParams}&text=${encodeURIComponent(
      fontPreviewSample
    )}&display=swap`;

    let linkEl = document.getElementById(
      "maktaba-font-previews"
    ) as HTMLLinkElement | null;
    if (!linkEl) {
      linkEl = document.createElement("link");
      linkEl.id = "maktaba-font-previews";
      linkEl.rel = "stylesheet";
      document.head.appendChild(linkEl);
    }
    if (linkEl.href !== href) {
      linkEl.href = href;
    }
  }, [typoOpen, fontCatalog, prefs.googleFont, hoveredFont, fontPreviewSample]);

  function updatePref<K extends keyof SavedPrefs>(key: K, value: SavedPrefs[K]) {
    setPrefs((prev) => ({ ...prev, [key]: value }));
  }

  function handleResetTypography() {
    setPrefs((prev) => ({
      ...prev,
      fontSize: DEFAULT_TYPOGRAPHY.fontSize,
      googleFont: DEFAULT_TYPOGRAPHY.googleFont,
      lineHeight: DEFAULT_TYPOGRAPHY.lineHeight,
      wordSpacing: DEFAULT_TYPOGRAPHY.wordSpacing,
      letterSpacing: DEFAULT_TYPOGRAPHY.letterSpacing,
      margin: DEFAULT_TYPOGRAPHY.margin,
    }));
    toast.success("Typography reset to default");
  }

  // Re-apply highlights cleanly using inline DOM <mark> elements (zero RTL/zoom misalignment & zero SVG click-blocking)
  const reapplyHighlights = useCallback((rendition: Rendition) => {
    const palette = resolvedConfigRef.current.colors;
    const items = annotationsRef.current.map((ann) => ({
      id: ann.id,
      cfiRange: ann.cfiRange,
      fill: hexToRgba(resolveColorHex(ann.colorCode, palette), 0.42),
      selectedText: ann.highlightedText,
    }));
    applyDomHighlightsToRendition(rendition, items);
  }, []);

  // Apply styles to all active EPUB iframes whenever prefs change
  useEffect(() => {
    const rendition = renditionRef.current;
    if (!rendition) return;

    injectGoogleFontLink(document, prefs.googleFont);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const contentsList = (rendition.getContents() as any) || [];
      const arr = Array.isArray(contentsList) ? contentsList : [contentsList];
      for (const c of arr) {
        injectEpubDocumentStyles(c?.document, prefs, isRtlBookRef.current);
      }
    } catch {
      // ignore
    }

    const timer = setTimeout(() => {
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

    return () => clearTimeout(timer);
    // Only re-display EPUB when actual typography/theme/flow changes (not footer progress or animation style)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    prefs.theme,
    prefs.fontSize,
    prefs.googleFont,
    prefs.lineHeight,
    prefs.wordSpacing,
    prefs.letterSpacing,
    prefs.margin,
    prefs.flow,
    reapplyHighlights,
  ]);

  // Advance EPUB.js rendition reliably — with automatic spine fallback if EPUB.js gets stuck at a chapter boundary
  const advanceRendition = useCallback(async (direction: "next" | "prev") => {
    const rendition = renditionRef.current;
    const book = bookRef.current;
    if (!rendition) return;

    const beforeCfi = currentCfiRef.current;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const beforeLoc = rendition.currentLocation() as any;
    const beforeIndex: number | undefined = beforeLoc?.start?.index;

    try {
      if (direction === "next") await rendition.next();
      else await rendition.prev();
    } catch {
      // fall through to spine fallback
    }

    // Check if EPUB.js actually moved; if stuck at chapter/RTL rounding boundary, jump to adjacent spine section
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const afterLoc = rendition.currentLocation() as any;
    const afterCfi: string | undefined = afterLoc?.start?.cfi;

    if (book && beforeCfi && afterCfi === beforeCfi && typeof beforeIndex === "number") {
      const targetIndex = direction === "next" ? beforeIndex + 1 : beforeIndex - 1;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const targetSection = (book.spine as any)?.get?.(targetIndex);
      if (targetSection?.href) {
        try {
          await rendition.display(targetSection.href);
        } catch {
          // ignore
        }
      }
    }
  }, []);

  // Smooth animated page turn respecting RTL vs LTR and user's Page Turn style
  const turnPage = useCallback(
    (direction: "next" | "prev") => {
      const rendition = renditionRef.current;
      if (!rendition) return;

      const rtl = isRtlBookRef.current;
      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const animEnabled = resolvedConfigRef.current.pageTurnAnimation;
      const style =
        prefersReduced || !animEnabled || showHudRef.current
          ? "none"
          : prefsRef.current.pageTurnStyle ||
            resolvedConfigRef.current.pageTurnStyle ||
            "flip";

      if (style === "none" || prefsRef.current.flow !== "paginated") {
        void advanceRendition(direction);
        return;
      }

      if (style === "slide") {
        const slideDir: "left" | "right" =
          direction === "next" ? (rtl ? "right" : "left") : rtl ? "left" : "right";
        setPageAnim(slideDir);
        void advanceRendition(direction);
        setTimeout(() => setPageAnim(null), 190);
        return;
      }

      // Diagonal Page-Peel / Corner-Curl animation showing Page X peeling away to reveal Page Y underneath
      if (flipAnimatingRef.current) {
        void advanceRendition(direction);
        return;
      }
      flipAnimatingRef.current = true;
      const snapshot = captureEpubPageSnapshot(viewerRef.current);
      const spine: "left" | "right" =
        direction === "next"
          ? rtl
            ? "right"
            : "left"
          : rtl
            ? "left"
            : "right";
      flipSpineRef.current = spine;

      setFlipState({ spine, direction, snapshot });
      curlProgress.set(0);
      void advanceRendition(direction);

      animate(curlProgress, 1, {
        duration: 0.46,
        ease: [0.22, 1, 0.36, 1],
        onComplete: () => {
          flipAnimatingRef.current = false;
          setFlipState(null);
          curlProgress.set(0);
        },
      });
    },
    [advanceRendition, curlProgress]
  );

  // Debounced progress sync to PostgreSQL + immediate per-device localStorage backup
  const syncProgress = useCallback(
    (cfi: string, pct: number) => {
      currentCfiRef.current = cfi;
      progressPctRef.current = pct;
      try {
        localStorage.setItem(`maktaba-cfi-${bookId}`, cfi);
        localStorage.setItem(
          `maktaba-device-progress-${bookId}`,
          JSON.stringify({ cfi, pct, updatedAt: Date.now() })
        );
      } catch {
        // ignore
      }
      if (progressTimerRef.current) clearTimeout(progressTimerRef.current);
      progressTimerRef.current = setTimeout(() => {
        const device = getOrCreateDeviceIdentity();
        const payload = {
          bookId,
          currentCfi: cfi,
          progressPercentage: pct,
          deviceId: device.deviceId,
          deviceName: device.deviceName,
          platform: device.platform,
        };
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          enqueueSync("progress", payload);
          return;
        }
        fetch("/api/progress", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }).catch(() => {
          enqueueSync("progress", payload);
        });
      }, 800);
    },
    [bookId]
  );

  // Initialize book & EPUB.js rendition
  useEffect(() => {
    let mounted = true;

    async function init() {
      try {
        let bookMeta: BookMeta | null = null;
        try {
          const res = await fetch(`/api/books/${bookId}`);
          if (res.ok) {
            const data = (await res.json()) as { book: BookMeta };
            bookMeta = data.book;
            await cacheBookAnnotations(bookId, bookMeta.annotations || []);
          }
        } catch {
          // Offline fallback
        }

        if (!bookMeta) {
          const cached = await getCachedBook(bookId);
          const cachedAnns = await getCachedBookAnnotations<AnnotationRecord>(bookId);
          if (!cached) throw new Error("Book not available offline");
          bookMeta = {
            id: cached.id,
            title: cached.title,
            author: cached.author,
            language: cached.language,
            progress: cached.progress,
            annotations: cachedAnns,
          };
        }
        if (!mounted) return;

        const rtl =
          bookMeta.language === "ar" || isArabicText(bookMeta.title || "");
        setIsRtlBook(rtl);
        isRtlBookRef.current = rtl;

        setMeta(bookMeta);
        setAnnotations(bookMeta.annotations || []);
        annotationsRef.current = bookMeta.annotations || [];
        if (bookMeta.bookSettings) {
          setBookSettings(bookMeta.bookSettings);
          cacheBookSettings(bookId, bookMeta.bookSettings);
        }
        if (bookMeta.progress) {
          setProgressPct(bookMeta.progress.progressPercentage);
        }

        // Load bookmarks for this book
        fetch(`/api/bookmarks?bookId=${bookId}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((bData) => {
            if (mounted && bData?.bookmarks) setBookmarks(bData.bookmarks);
          })
          .catch(() => {});

        // Load EPUB from IndexedDB offline cache first, or download & cache automatically
        let arrayBuffer = await getOfflineEpub(bookId);
        if (!arrayBuffer) {
          const epubRes = await fetch(`/api/books/${bookId}/file`);
          if (!epubRes.ok) throw new Error("Failed to download EPUB");
          arrayBuffer = await epubRes.arrayBuffer();
          saveEpubOffline(bookId, arrayBuffer).catch(() => {});
        }
        if (!mounted || !viewerRef.current) return;

        const book = ePub(arrayBuffer);
        bookRef.current = book;

        const rendition = book.renderTo(viewerRef.current, {
          width: "100%",
          height: "100%",
          flow: prefsRef.current.flow,
          spread: "none",
          defaultDirection: rtl ? "rtl" : "ltr",
        });
        renditionRef.current = rendition;

        // Wrap rendition.display so inline <mark> highlights are always unwrapped
        // before epubjs resolves a CFI (preventing IndexSizeError in EpubCFI.toRange),
        // with a safe chapter-level fallback and automatic highlight re-application.
        const rawDisplay = rendition.display.bind(rendition);
        rendition.display = (async (target?: string) => {
          clearDomHighlightsFromRendition(rendition);
          try {
            const result = await rawDisplay(target);
            if (mounted) reapplyHighlights(rendition);
            return result;
          } catch (err) {
            if (typeof target === "string") {
              const fallback = toFallbackChapterCfi(target);
              if (fallback) {
                try {
                  const res = await rawDisplay(fallback);
                  if (mounted) reapplyHighlights(rendition);
                  return res;
                } catch {
                  // fall through
                }
              }
            }
            if (mounted) reapplyHighlights(rendition);
            throw err;
          }
        }) as typeof rendition.display;

        // Inject dark/theme CSS & Google Font BEFORE chapter paints (zero white flash)
        // + intercept clicks on Arabic/EPUB footnotes for Kindle-style pop-ups
        // + mouse wheel page turning in paginated mode
        // + deferred text-selection settle so touch long-press / handle dragging finishes before opening drawer
        let lastWheelTs = 0;
        let isIframePointerDown = false;
        let lastPointerWasTouch = false;
        let selectionSettleTimer: ReturnType<typeof setTimeout> | null = null;
        let pendingSelection: {
          cfiRange: string;
          contents: {
            window: Window;
            cfiFromRange?: (range: Range) => string;
          };
        } | null = null;

        const clearSelectionSettleTimer = () => {
          if (selectionSettleTimer) {
            clearTimeout(selectionSettleTimer);
            selectionSettleTimer = null;
          }
        };

        const scheduleSelectionOpen = (
          openFn: (
            cfiRange: string,
            contents: { window: Window; cfiFromRange?: (range: Range) => string }
          ) => void
        ) => {
          clearSelectionSettleTimer();
          if (isIframePointerDown || !pendingSelection) return;
          const delay = lastPointerWasTouch ? 550 : 120;
          selectionSettleTimer = setTimeout(() => {
            selectionSettleTimer = null;
            if (isIframePointerDown || !pendingSelection) return;
            const current = pendingSelection;
            pendingSelection = null;
            const sel = current.contents.window.getSelection();
            const finalText = sel?.toString().trim() || "";
            if (!finalText) return;
            let finalCfi = current.cfiRange;
            try {
              if (sel && sel.rangeCount > 0 && current.contents.cfiFromRange) {
                const computed = current.contents.cfiFromRange(sel.getRangeAt(0));
                if (computed) finalCfi = computed;
              }
            } catch {
              // keep original cfiRange
            }
            openFn(finalCfi, current.contents);
          }, delay);
        };

        rendition.hooks.content.register(
          (contents: { document: Document; section?: { href?: string } }) => {
            injectEpubDocumentStyles(
              contents.document,
              prefsRef.current,
              isRtlBookRef.current
            );

            contents.document.addEventListener("keydown", (e: KeyboardEvent) => {
              if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
                e.preventDefault();
                window.dispatchEvent(new Event("maktaba-open-cmdk"));
                return;
              }
              if (e.key === "?") {
                e.preventDefault();
                window.dispatchEvent(new Event("maktaba-open-shortcuts"));
                return;
              }
              if (!e.ctrlKey && !e.metaKey && !e.altKey) {
                const k = e.key.toLowerCase();
                if (
                  [
                    "t",
                    "h",
                    "b",
                    "escape",
                    "f",
                    "/",
                    "a",
                    "+",
                    "=",
                    "-",
                    "0",
                    "m",
                    " ",
                    "arrowleft",
                    "arrowright",
                    "audiovolumeup",
                    "audiovolumedown",
                    "volumeup",
                    "volumedown",
                    "pageup",
                    "pagedown",
                  ].includes(k)
                ) {
                  e.preventDefault();
                  window.dispatchEvent(
                    new KeyboardEvent("keydown", {
                      key: e.key,
                      shiftKey: e.shiftKey,
                    })
                  );
                }
              }
            });

            // 1:1 finger-tracking book page swipe inside iframe (paginated mode)
            let dragStartX: number | null = null;
            let dragStartY: number | null = null;
            let dragStartTime = 0;
            let dragMode: "none" | "horizontal" | "vertical" = "none";
            let dragGoNext = true;
            let dragProgress = 0;
            let dragSnapshot: EpubPageSnapshot | null = null;

            contents.document.addEventListener(
              "touchstart",
              (e: TouchEvent) => {
                if (prefsRef.current.flow !== "paginated" || e.touches.length !== 1) return;
                dragStartX = e.touches[0].screenX;
                dragStartY = e.touches[0].screenY;
                dragStartTime = Date.now();
                dragMode = "none";
                dragProgress = 0;
                dragSnapshot = null;
              },
              { passive: true }
            );

            contents.document.addEventListener(
              "touchmove",
              (e: TouchEvent) => {
                if (dragStartX === null || dragStartY === null || e.touches.length !== 1) return;
                const dx = e.touches[0].screenX - dragStartX;
                const dy = e.touches[0].screenY - dragStartY;

                if (dragMode === "none") {
                  if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
                  dragMode = Math.abs(dx) >= Math.abs(dy) ? "horizontal" : "vertical";
                  if (dragMode === "horizontal" && (prefsRef.current.pageTurnStyle || "flip") === "flip") {
                    dragSnapshot = captureEpubPageSnapshot(viewerRef.current);
                  }
                }
                if (dragMode !== "horizontal") return;

                const style = prefsRef.current.pageTurnStyle || "flip";
                if (style !== "flip") return;

                const rtl = isRtlBookRef.current;
                dragGoNext = rtl ? dx > 0 : dx < 0;
                const width = Math.max(280, window.innerWidth * 0.78);
                dragProgress = Math.min(1, Math.abs(dx) / width);

                const spine: "left" | "right" = dragGoNext
                  ? rtl
                    ? "right"
                    : "left"
                  : rtl
                    ? "left"
                    : "right";
                flipSpineRef.current = spine;
                setFlipState((prev) =>
                  prev && prev.spine === spine && prev.direction === (dragGoNext ? "next" : "prev")
                    ? prev
                    : { spine, direction: dragGoNext ? "next" : "prev", snapshot: dragSnapshot }
                );
                curlProgress.set(dragProgress);
              },
              { passive: true }
            );

            contents.document.addEventListener(
              "touchend",
              (e: TouchEvent) => {
                if (dragStartX === null) return;
                const endX = e.changedTouches[0]?.screenX ?? dragStartX;
                const dx = endX - dragStartX;
                const dt = Math.max(1, Date.now() - dragStartTime);
                const velocity = Math.abs(dx) / dt;
                const wasHorizontal = dragMode === "horizontal";

                dragStartX = null;
                dragStartY = null;
                dragMode = "none";

                if (!wasHorizontal) return;

                const rtl = isRtlBookRef.current;
                const style = prefsRef.current.pageTurnStyle || "flip";
                const goNext = rtl ? dx > 0 : dx < 0;

                if (style !== "flip") {
                  if (Math.abs(dx) > 45) {
                    turnPage(goNext ? "next" : "prev");
                  }
                  return;
                }

                const shouldTurn = dragProgress > 0.22 || velocity > 0.45;
                flipAnimatingRef.current = true;

                if (shouldTurn) {
                  void advanceRendition(goNext ? "next" : "prev");
                  animate(curlProgress, 1, {
                    type: "spring",
                    stiffness: 220,
                    damping: 26,
                    onComplete: () => {
                      flipAnimatingRef.current = false;
                      setFlipState(null);
                      curlProgress.set(0);
                    },
                  });
                } else {
                  animate(curlProgress, 0, {
                    type: "spring",
                    stiffness: 300,
                    damping: 30,
                    onComplete: () => {
                      flipAnimatingRef.current = false;
                      setFlipState(null);
                      curlProgress.set(0);
                    },
                  });
                }
              },
              { passive: true }
            );

            contents.document.addEventListener(
              "wheel",
              (e: WheelEvent) => {
                if (prefsRef.current.flow !== "paginated") return;
                if (Math.abs(e.deltaY) < 15 && Math.abs(e.deltaX) < 15) return;
                const now = Date.now();
                if (now - lastWheelTs < 260) return;
                lastWheelTs = now;
                const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
                turnPage(delta > 0 ? "next" : "prev");
              },
              { passive: true }
            );

            // 3-Zone Kindle Tap/Click Navigation inside iframe:
            // Outer 1/6 left & right turn pages (RTL-aware), Center 1/3 toggles Zoom-Out HUD
            let pointerDownPos: { x: number; y: number } | null = null;
            contents.document.addEventListener(
              "pointerdown",
              (e: PointerEvent) => {
                pointerDownPos = { x: e.screenX, y: e.screenY };
                isIframePointerDown = true;
                lastPointerWasTouch = e.pointerType === "touch" || e.pointerType === "pen";
                clearSelectionSettleTimer();
              },
              { passive: true }
            );

            const handlePointerRelease = () => {
              isIframePointerDown = false;
              if (pendingSelection) {
                scheduleSelectionOpen(openSelectionDrawer);
              }
            };
            contents.document.addEventListener("pointerup", handlePointerRelease, {
              passive: true,
            });
            contents.document.addEventListener("touchend", handlePointerRelease, {
              passive: true,
            });
            contents.document.addEventListener("touchcancel", handlePointerRelease, {
              passive: true,
            });
            contents.document.addEventListener("selectionchange", () => {
              if (pendingSelection && !isIframePointerDown) {
                scheduleSelectionOpen(openSelectionDrawer);
              }
            });

            contents.document.addEventListener(
              "click",
              async (e: MouseEvent) => {
                const target = e.target as HTMLElement | null;
                const anchor = target?.closest("a") as HTMLAnchorElement | null;
                if (anchor) {
                  if (!isFootnoteLink(anchor)) return;

                  e.preventDefault();
                  e.stopPropagation();

                  const sectionHref =
                    contents.section?.href ||
                    (typeof (contents as { sectionIndex?: number }).sectionIndex === "number"
                      ? book.spine.get((contents as { sectionIndex?: number }).sectionIndex!)?.href || ""
                      : "") ||
                    "";
                  const resolved = await resolveFootnoteFromBook(
                    book,
                    contents.document,
                    sectionHref,
                    anchor
                  );
                  if (resolved) {
                    setActiveFootnote(resolved);
                  } else {
                    // Fallback: navigate to the link normally if we couldn't extract text
                    const href = anchor.getAttribute("href");
                    if (href) {
                      void rendition.display(href).catch(() => {});
                    }
                  }
                  return;
                }

                // Ignore if user dragged/swiped or selected text
                if (pointerDownPos) {
                  const moved = Math.hypot(
                    e.screenX - pointerDownPos.x,
                    e.screenY - pointerDownPos.y
                  );
                  if (moved > 8) return;
                }
                const sel = contents.document.defaultView?.getSelection()?.toString().trim();
                if (sel && sel.length > 0) return;

                const iframe = viewerRef.current?.querySelector("iframe");
                const iframeRect = iframe?.getBoundingClientRect();
                const scale =
                  iframe && iframeRect && iframe.offsetWidth > 0
                    ? iframeRect.width / iframe.offsetWidth
                    : 1;
                const viewportX = iframeRect
                  ? iframeRect.left + e.clientX * scale
                  : e.clientX;
                const ratio = viewportX / Math.max(1, window.innerWidth);

                // Outer 1/6 edges ALWAYS turn pages, even if a highlight extends into the edge
                if (ratio <= 1 / 6) {
                  turnPage(isRtlBookRef.current ? "next" : "prev");
                  return;
                }
                if (ratio >= 5 / 6) {
                  turnPage(isRtlBookRef.current ? "prev" : "next");
                  return;
                }

                // Tapping a highlighted word inside the middle zone opens the Highlight & Note drawer
                const markEl = target?.closest(
                  "mark[data-midad-ann-id]"
                ) as HTMLElement | null;
                if (markEl) {
                  const annId = markEl.getAttribute("data-midad-ann-id");
                  const found = annotationsRef.current.find((a) => a.id === annId);
                  if (found) {
                    e.preventDefault();
                    e.stopPropagation();
                    setEditingAnnotation(found);
                    return;
                  }
                }

                if (ratio >= 1 / 3 && ratio <= 2 / 3) {
                  setShowHud((s) => !s);
                }
              },
              true
            );
          }
        );

        let localDeviceProgress: { cfi: string; pct: number } | null = null;
        try {
          const rawDev = localStorage.getItem(`maktaba-device-progress-${bookId}`);
          if (rawDev) {
            localDeviceProgress = JSON.parse(rawDev);
          } else {
            const legacyCfi = localStorage.getItem(`maktaba-cfi-${bookId}`);
            if (legacyCfi) {
              localDeviceProgress = {
                cfi: legacyCfi,
                pct: bookMeta.progress?.progressPercentage ?? 0,
              };
            }
          }
        } catch {
          // ignore
        }

        // Cross-Device Whispersync check: compare this device's saved position vs other named devices
        const currentDevice = getOrCreateDeviceIdentity();
        const remoteDevices = (bookMeta.deviceProgresses || []).filter(
          (dp) => dp.deviceId !== currentDevice.deviceId && dp.currentCfi
        );
        setOtherDevices(remoteDevices);
        const otherDeviceProgress = remoteDevices[0];
        const remoteProgress = bookMeta.progress;

        if (!initialCfiParam && localDeviceProgress) {
          if (
            otherDeviceProgress &&
            otherDeviceProgress.currentCfi !== localDeviceProgress.cfi &&
            Math.abs(
              Math.round(otherDeviceProgress.progressPercentage) -
                Math.round(localDeviceProgress.pct)
            ) >= 1
          ) {
            setRemoteSyncPrompt({
              remoteCfi: otherDeviceProgress.currentCfi,
              remotePct: Math.round(otherDeviceProgress.progressPercentage),
              localPct: Math.round(localDeviceProgress.pct),
              deviceName: otherDeviceProgress.deviceName,
              platform: otherDeviceProgress.platform || "desktop",
            });
          } else if (
            !otherDeviceProgress &&
            remoteProgress &&
            remoteProgress.currentCfi &&
            remoteProgress.currentCfi !== localDeviceProgress.cfi &&
            Math.abs(
              Math.round(remoteProgress.progressPercentage) -
                Math.round(localDeviceProgress.pct)
            ) >= 2
          ) {
            setRemoteSyncPrompt({
              remoteCfi: remoteProgress.currentCfi,
              remotePct: Math.round(remoteProgress.progressPercentage),
              localPct: Math.round(localDeviceProgress.pct),
              deviceName: "Other device",
              platform: "mobile",
            });
          }
        }

        const initialPct = Math.round(
          localDeviceProgress?.pct ?? remoteProgress?.progressPercentage ?? 0
        );
        if (initialPct > 0) {
          setProgressPct(initialPct);
          progressPctRef.current = initialPct;
        }

        const startCfi =
          initialCfiParam || localDeviceProgress?.cfi || remoteProgress?.currentCfi;
        if (startCfi) currentCfiRef.current = startCfi;
        try {
          await rendition.display(startCfi || undefined);
        } catch {
          // Stale or invalid saved CFI — fall back to the start of the book
          currentCfiRef.current = "";
          await rendition.display().catch(() => {});
        }

        const nav = await book.loaded.navigation;
        if (mounted) setToc(nav.toc || []);

        reapplyHighlights(rendition);

        rendition.on("rendered", () => {
          setTimeout(() => {
            if (mounted) reapplyHighlights(rendition);
          }, 0);
        });

        rendition.on("resized", () => {
          reapplyHighlights(rendition);
        });

        // Generate locations in background and immediately sync exact % + location once ready (fixes 0% on reopen)
        book.ready
          .then(() => book.locations.generate(1200))
          .then(() => {
            if (!mounted || !currentCfiRef.current) return;
            const totalLocs = book.locations.length();
            const currentLoc = Number(
              book.locations.locationFromCfi(currentCfiRef.current)
            );
            const exactPct = Math.round(
              book.locations.percentageFromCfi(currentCfiRef.current) * 100
            );
            if (!Number.isNaN(exactPct)) {
              setProgressPct(exactPct);
              progressPctRef.current = exactPct;
            }
            setReadingMetrics((prev) => ({
              ...prev,
              currentLocation: Number.isFinite(currentLoc) ? Math.max(1, currentLoc) : prev.currentLocation,
              totalLocations: totalLocs > 0 ? totalLocs : prev.totalLocations,
            }));

            // Reconcile saved timeline dots so each dot's % matches its true CFI position
            if (totalLocs > 0) {
              setTimelineHistory((prev) => {
                if (prev.length === 0) return prev;
                const repaired: TimelineEntry[] = [];
                let changed = false;
                for (const entry of prev) {
                  let truePct = entry.pct;
                  try {
                    const computed = Math.round(book.locations.percentageFromCfi(entry.cfi) * 100);
                    if (Number.isFinite(computed)) truePct = computed;
                  } catch {
                    // keep existing pct if CFI lookup fails
                  }
                  if (truePct !== entry.pct) changed = true;
                  if (repaired.some((r) => Math.abs(r.pct - truePct) <= 1)) {
                    changed = true;
                    continue;
                  }
                  repaired.push({ ...entry, pct: truePct });
                }
                if (changed) saveTimelineHistory(bookId, repaired);
                return changed ? repaired : prev;
              });
            }
          })
          .catch(() => {});

        rendition.on(
          "relocated",
          (location: {
            start: {
              cfi: string;
              href?: string;
              percentage?: number;
              displayed?: { page: number; total: number };
            };
          }) => {
            if (!mounted) return;
            const cfi = location.start.cfi;
            const hasLocations = book.locations.length() > 0;
            const totalLocs = hasLocations ? book.locations.length() : 0;
            const currentLoc = hasLocations
              ? Number(book.locations.locationFromCfi(cfi))
              : 0;
            const computedPct = hasLocations
              ? Math.round(book.locations.percentageFromCfi(cfi) * 100)
              : Math.round((location.start.percentage || 0) * 100);

            // Prevent overwriting saved % with 0% before locations finish generating
            const nextPct =
              !hasLocations && computedPct === 0 && progressPctRef.current > 0
                ? progressPctRef.current
                : computedPct;

            // Adaptive reading speed tracking (clamped 8s..240s per page, rolling last 8 turns)
            const now = Date.now();
            if (lastPageTurnTsRef.current !== null && currentCfiRef.current !== cfi) {
              const elapsedSec = (now - lastPageTurnTsRef.current) / 1000;
              if (elapsedSec >= 8 && elapsedSec <= 240) {
                const nextHist = [...pageTurnSecHistoryRef.current, elapsedSec].slice(-8);
                pageTurnSecHistoryRef.current = nextHist;
                const avg = nextHist.reduce((a, b) => a + b, 0) / nextHist.length;
                setSecPerPage(avg);
              }
            }
            lastPageTurnTsRef.current = now;

            // Update chapter page & book location metrics
            const dispPage = location.start.displayed?.page ?? 0;
            const dispTotal = location.start.displayed?.total ?? 0;
            setReadingMetrics((prev) => ({
              currentLocation:
                hasLocations && Number.isFinite(currentLoc)
                  ? Math.max(1, currentLoc)
                  : prev.currentLocation,
              totalLocations: hasLocations ? totalLocs : prev.totalLocations,
              chapterPage: dispPage > 0 ? dispPage : prev.chapterPage,
              chapterTotal: dispTotal > 0 ? dispTotal : prev.chapterTotal,
            }));

            // Kindle Location Timeline: if user jumped >= 3% non-sequentially, record origin on timeline
            if (
              hasLocations &&
              currentCfiRef.current &&
              currentCfiRef.current !== cfi &&
              Math.abs(nextPct - progressPctRef.current) >= 3
            ) {
              pushTimelinePoint(
                currentCfiRef.current,
                progressPctRef.current,
                currentLabelRef.current
              );
            }

            setProgressPct(nextPct);
            if (location.start.href) {
              const match = (nav.toc || []).find((item) =>
                location.start.href?.includes(item.href.split("#")[0])
              );
              if (match) {
                const lbl = match.label.trim();
                setCurrentLabel(lbl);
                currentLabelRef.current = lbl;
              }
            }
            syncProgress(cfi, nextPct);
          }
        );

        // Text selection -> Offline multi-dict + Live dict (auto-cached) + Google Translate + Auto-save
        const openSelectionDrawer = async (
          cfiRange: string,
          contents: { window: Window; cfiFromRange?: (range: Range) => string }
        ) => {
          const text = contents.window.getSelection()?.toString().trim() || "";
          if (!text) return;

          setSelectedText(text);
          setSelectedCfi(cfiRange);
          setNoteInput("");
          setHandwritingInput(null);
          setAiExplanation(null);
          setSelectionNoteMode(resolvedConfigRef.current.defaultNoteMode);
          setCustomDef("");
          setOnlineTranslation(null);
          setAutoSavedId(null);
          setDictResults([]);
          setSelectionOpen(true);

          const words = text.trim().split(/\s+/).filter(Boolean);
          const isWordLookup = words.length <= 2;
          const lookupTerm = words.join(" ");
          const firstWord = words[0] || text;
          const wordLang: "ar" | "en" = isArabicText(text) ? "ar" : "en";

          let localMatches: CachedDictEntry[] = [];
          if (isWordLookup) {
            setDictLoading(true);
            localMatches = await lookupWordOfflineAll(lookupTerm);
            if (localMatches.length === 0 && words.length === 2) {
              localMatches = await lookupWordOfflineAll(firstWord);
            }
            setDictResults(localMatches);

            if (
              localMatches.length === 0 &&
              typeof navigator !== "undefined" &&
              navigator.onLine
            ) {
              try {
                const liveRes = await fetch(
                  `/api/dictionaries/lookup?word=${encodeURIComponent(lookupTerm)}`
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
          } else {
            setDictLoading(false);
          }

          let resolvedMeaning = localMatches[0]?.definition || "";

          if (isWordLookup && typeof navigator !== "undefined" && navigator.onLine) {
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

          const appSettings = loadAppSettings();
          const shouldAutoSave =
            isWordLookup &&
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
                  word: lookupTerm,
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
        };

        rendition.on(
          "selected",
          (
            cfiRange: string,
            contents: { window: Window; cfiFromRange?: (range: Range) => string }
          ) => {
            pendingSelection = { cfiRange, contents };
            if (!isIframePointerDown) {
              scheduleSelectionOpen(openSelectionDrawer);
            }
          }
        );

        // Touch swipe is handled 1:1 on contents.document inside rendition.hooks.content.register

        if (mounted) setViewerReady(true);
      } catch (err) {
        console.error(err);
        if (mounted) {
          toast.error("Failed to open EPUB");
          setViewerReady(true);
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

  // Keyboard navigation respecting RTL vs LTR + Command Palette reader commands
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if (isTyping) return;

      if (e.key === "ArrowRight") {
        turnPage(isRtlBookRef.current ? "prev" : "next");
      } else if (e.key === "ArrowLeft") {
        turnPage(isRtlBookRef.current ? "next" : "prev");
      } else if (resolvedConfigRef.current.volumeKeyTurn) {
        const k = e.key.toLowerCase();
        const invert = resolvedConfigRef.current.volumeKeyInvert;
        if (k === "audiovolumedown" || k === "volumedown" || k === "pagedown") {
          e.preventDefault();
          turnPage(invert ? "prev" : "next");
        } else if (k === "audiovolumeup" || k === "volumeup" || k === "pageup") {
          e.preventDefault();
          turnPage(invert ? "next" : "prev");
        }
      }
    }
    function onReaderCmd(e: Event) {
      const detail = (e as CustomEvent<{ cmd: string; value?: string }>).detail;
      if (!detail) return;
      switch (detail.cmd) {
        case "toc":
          setTocTab("chapters");
          setTocOpen(true);
          break;
        case "highlights":
          setTocTab("highlights");
          setTocOpen(true);
          break;
        case "bookmark":
          handleToggleBookmark();
          break;
        case "hud-toggle":
          setShowHud((s) => !s);
          break;
        case "search":
          setSearchOpen(true);
          break;
        case "typography":
          setTypoOpen(true);
          break;
        case "font-inc":
          setPrefs((p) => ({ ...p, fontSize: Math.min(220, p.fontSize + 10) }));
          break;
        case "font-dec":
          setPrefs((p) => ({ ...p, fontSize: Math.max(75, p.fontSize - 10) }));
          break;
        case "font-reset":
          handleResetTypography();
          break;
        case "flow-paginated":
          updatePref("flow", "paginated");
          renditionRef.current?.flow("paginated");
          break;
        case "flow-scrolled":
          updatePref("flow", "scrolled-doc");
          renditionRef.current?.flow("scrolled-doc");
          break;
        case "flow-toggle": {
          const next = prefsRef.current.flow === "paginated" ? "scrolled-doc" : "paginated";
          updatePref("flow", next);
          renditionRef.current?.flow(next);
          break;
        }
        case "next":
          turnPage("next");
          break;
        case "prev":
          turnPage("prev");
          break;
        case "theme":
          if (detail.value && detail.value in THEME_STYLES) {
            updatePref("theme", detail.value as ReaderTheme);
          }
          break;
      }
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("maktaba-reader-cmd", onReaderCmd);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("maktaba-reader-cmd", onReaderCmd);
    };
  }, [turnPage]);

  // Clear stale iframe text selection when closing selection drawer
  function handleSelectionDrawerChange(open: boolean) {
    setSelectionOpen(open);
    if (!open && renditionRef.current) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const contentsList = (renditionRef.current.getContents() as any) || [];
        const arr = Array.isArray(contentsList) ? contentsList : [contentsList];
        for (const c of arr) {
          c?.window?.getSelection()?.removeAllRanges();
        }
      } catch {
        // ignore
      }
    }
  }

  // Live In-Book Search while typing (350ms debounce + cancellation)
  useEffect(() => {
    const book = bookRef.current;
    const q = localQuery.trim();
    if (!searchOpen || !book || q.length < 2) {
      setLocalResults([]);
      setLocalSearching(false);
      return;
    }

    const reqId = ++searchReqIdRef.current;
    setLocalSearching(true);

    const timer = setTimeout(async () => {
      try {
        const normalizedQ = normalizeArabic(q).toLowerCase();
        const hits: LocalSearchHit[] = [];
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const spineItems = (book.spine as any)?.spineItems || [];

        for (const item of spineItems) {
          if (reqId !== searchReqIdRef.current) return;
          await item.load(book.load.bind(book));
          const chapterMatch = toc.find((navItem) =>
            item.href && navItem.href.split("#")[0].endsWith(item.href.split("#")[0])
          );
          const chapterTitle = chapterMatch?.label?.trim() || item.idref || null;

          const nativeResults = await item.find(q);
          for (const r of nativeResults) {
            const pct =
              book.locations.length() > 0
                ? Math.round(book.locations.percentageFromCfi(r.cfi) * 100)
                : null;
            hits.push({
              cfi: r.cfi,
              excerpt: r.excerpt,
              chapterTitle,
              locationPct: pct,
            });
          }
          if (nativeResults.length === 0 && isArabicText(q) && item.document?.body) {
            const bodyText = item.document.body.textContent || "";
            const normBody = normalizeArabic(bodyText).toLowerCase();
            const idx = normBody.indexOf(normalizedQ);
            if (idx !== -1) {
              const snippet = bodyText.slice(Math.max(0, idx - 40), idx + 80).trim();
              hits.push({
                cfi: item.href,
                excerpt: snippet,
                chapterTitle,
                locationPct: null,
              });
            }
          }
          item.unload();
          if (hits.length >= 40) break;
        }
        if (reqId === searchReqIdRef.current) {
          setLocalResults(hits);
        }
      } catch {
        // ignore
      } finally {
        if (reqId === searchReqIdRef.current) {
          setLocalSearching(false);
        }
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [localQuery, searchOpen]);

  const activePageBookmark = bookmarks.find(
    (b) => b.cfi === currentCfiRef.current
  );

  async function handleToggleBookmark() {
    const cfi = currentCfiRef.current;
    if (!cfi) return;

    if (activePageBookmark) {
      setBookmarks((prev) => prev.filter((b) => b.id !== activePageBookmark.id));
      await fetch(`/api/bookmarks/${activePageBookmark.id}`, { method: "DELETE" }).catch(() => {});
      toast.success("Bookmark removed");
      return;
    }

    try {
      const res = await fetch("/api/bookmarks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId,
          cfi,
          chapterTitle: currentLabel || meta?.title || null,
          progressPercentage: progressPct,
        }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setBookmarks((prev) => [data.bookmark, ...prev]);
      toast.success("Page bookmarked", {
        action: {
          label: "Name it",
          onClick: () => {
            setTocTab("bookmarks");
            setTocOpen(true);
            setEditingBookmarkId(data.bookmark.id);
            setEditingBookmarkLabel(data.bookmark.label || "");
          },
        },
      });
    } catch {
      toast.error("Failed to save bookmark");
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

  async function handleDeleteBookmark(id: string) {
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
    await fetch(`/api/bookmarks/${id}`, { method: "DELETE" }).catch(() => {});
    toast.success("Bookmark removed");
  }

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

  async function handleManualSaveVocabulary() {
    const definition =
      customDef.trim() || dictResults[0]?.definition || onlineTranslation || "";
    if (!selectedText || !definition) {
      toast.error("Please enter a definition before saving");
      return;
    }

    const payload = {
      bookId,
      word: selectedText.split(/\s+/)[0] || selectedText,
      contextSentence: selectedText,
      translation: definition,
      sourceLanguage: isArabicText(selectedText) ? "ar" : "en",
      targetLanguage: isArabicText(definition) ? "ar" : "en",
      source: "manual",
    };

    try {
      const res = await fetch("/api/vocabulary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error();
      toast.success("Saved to Vocabulary Builder (Manual)");
      handleSelectionDrawerChange(false);
    } catch {
      await enqueueSync("createVocab", payload);
      toast.info("Saved offline — will sync when back online");
      handleSelectionDrawerChange(false);
    }
  }

  async function handleTranslateSelection() {
    if (!selectedText.trim()) return;
    setTranslating(true);
    try {
      const trRes = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: selectedText }),
      });
      if (trRes.ok) {
        const trData = await trRes.json();
        if (trData.translatedText) {
          setOnlineTranslation(trData.translatedText);
        } else {
          toast.error("No translation returned");
        }
      } else {
        toast.error("Translation failed");
      }
    } catch {
      toast.error("Could not reach translation service");
    } finally {
      setTranslating(false);
    }
  }

  async function handleExplainSelection(styleId?: string) {
    if (!selectedText.trim()) return;
    setExplainingAi(true);
    try {
      const res = await fetch("/api/ai/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: "explain",
          text: selectedText,
          context: meta?.title || undefined,
          styleId: styleId || globalSettings.aiConfig.defaultExplainStyleId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Failed to explain passage");
        return;
      }
      setAiExplanation(data.result || "");
    } catch {
      toast.error("Could not reach AI provider");
    } finally {
      setExplainingAi(false);
    }
  }

  async function handleImproveSelectionNote(styleId?: string) {
    if (!noteInput.trim()) {
      toast.error("Write or dictate a note first");
      return;
    }
    setImprovingNote(true);
    try {
      const res = await fetch("/api/ai/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: "improve",
          text: noteInput,
          styleId: styleId || globalSettings.aiConfig.defaultImproveStyleId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Failed to improve note");
        return;
      }
      if (data.result) {
        setNoteInput(data.result);
        toast.success(`Improved (${data.styleName || "AI"})`);
      }
    } catch {
      toast.error("Could not reach AI provider");
    } finally {
      setImprovingNote(false);
    }
  }

  async function handleSaveHighlight() {
    if (!selectedCfi || !selectedText) return;
    const payload = {
      bookId,
      cfiRange: selectedCfi,
      highlightedText: selectedText,
      noteContent: noteInput.trim() || null,
      handwrittenData: handwritingInput,
      noteMode: selectionNoteMode,
      colorCode: highlightColor,
    };
    const fill = hexToRgba(
      resolveColorHex(highlightColor, resolvedConfig.colors),
      0.45
    );

    try {
      const res = await fetch("/api/annotations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      const savedAnn: AnnotationRecord = data.annotation;
      const nextList = [savedAnn, ...annotationsRef.current];
      setAnnotations(nextList);
      annotationsRef.current = nextList;
      cacheBookAnnotations(bookId, nextList);

      if (renditionRef.current) {
        reapplyHighlights(renditionRef.current);
      }

      toast.success("Highlight saved");
      handleSelectionDrawerChange(false);
    } catch {
      const localAnn: AnnotationRecord = {
        id: `offline-${Date.now()}`,
        cfiRange: selectedCfi,
        highlightedText: selectedText,
        noteContent: noteInput.trim() || null,
        handwrittenData: handwritingInput,
        noteMode: selectionNoteMode,
        colorCode: highlightColor,
      };
      const nextList = [localAnn, ...annotationsRef.current];
      setAnnotations(nextList);
      annotationsRef.current = nextList;
      await cacheBookAnnotations(bookId, nextList);
      await enqueueSync("createAnnotation", payload);
      if (renditionRef.current) {
        reapplyHighlights(renditionRef.current);
      }
      toast.info("Highlight saved offline — will sync when back online");
      handleSelectionDrawerChange(false);
    }
  }

  async function handleUpdateAnnotationNote(
    ann: AnnotationRecord,
    data: {
      noteContent: string | null;
      handwrittenData: string | null;
      noteMode: "text" | "handwritten";
      colorCode: string;
    }
  ) {
    const nextList = annotationsRef.current.map((a) =>
      a.id === ann.id
        ? {
            ...a,
            noteContent: data.noteContent,
            handwrittenData: data.handwrittenData,
            noteMode: data.noteMode,
            colorCode: data.colorCode,
          }
        : a
    );
    setAnnotations(nextList);
    annotationsRef.current = nextList;
    if (renditionRef.current) {
      reapplyHighlights(renditionRef.current);
    }
    await cacheBookAnnotations(bookId, nextList);
    try {
      const res = await fetch(`/api/annotations/${ann.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error();
      toast.success("Highlight updated");
    } catch {
      if (!ann.id.startsWith("offline-")) {
        await enqueueSync("updateAnnotation", { id: ann.id, data });
      }
      toast.info("Updated offline — will sync when back online");
    }
  }

  async function handleDeleteAnnotation(ann: AnnotationRecord) {
    const nextList = annotationsRef.current.filter((a) => a.id !== ann.id);
    setAnnotations(nextList);
    annotationsRef.current = nextList;
    if (renditionRef.current) {
      reapplyHighlights(renditionRef.current);
    }
    await cacheBookAnnotations(bookId, nextList);
    try {
      const res = await fetch(`/api/annotations/${ann.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      toast.success("Highlight removed");
    } catch {
      if (!ann.id.startsWith("offline-")) {
        await enqueueSync("deleteAnnotation", { id: ann.id });
      }
      toast.info("Removed offline — will sync when back online");
    }
  }

  const colors = THEME_STYLES[prefs.theme];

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
          {isRtlBook && (
            <Badge variant="secondary" className="ms-1 hidden text-[10px] sm:inline-flex">
              RTL
            </Badge>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <ColorLegendTrigger
            colors={resolvedConfig.colors}
            onClick={() => setLegendOpen(true)}
          />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setPageFlipOpen((v) => !v)}
            aria-label="Page Flip Grid View"
            title="Page Flip Card Grid"
          >
            <LayoutGrid className="h-5 w-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={handleToggleBookmark}
            aria-label="Bookmark page"
            title={activePageBookmark ? "Remove bookmark" : "Bookmark this page"}
          >
            <Bookmark
              className={`h-5 w-5 ${
                activePageBookmark ? "fill-amber-500 text-amber-500" : ""
              }`}
            />
          </Button>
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
            aria-label={t("readingTheme")}
            title={t("readingTheme")}
          >
            <Palette className="h-5 w-5" />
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

      {/* Visible Reading Clock (Global + Per-Book Override) */}
      <ReadingClock
        visible={resolvedConfig.showClock}
        format={resolvedConfig.clockFormat}
        showHud={showHud}
        fgColor={colors.fg}
        surfaceColor={colors.surface}
        borderColor={colors.border}
      />

      {/* Main EPUB.js Canvas with Kindle Fullscreen ↔ Zoom-Out HUD Transition */}
      <div
        className="relative flex-1 overflow-hidden transition-colors duration-300"
        style={{ backgroundColor: showHud ? colors.surface : colors.bg }}
        onWheel={(e) => {
          if (!showHud) return;
          if (Math.abs(e.deltaY) < 10 && Math.abs(e.deltaX) < 10) return;
          const now = Date.now();
          if (now - hudWheelTsRef.current < 110) return;
          hudWheelTsRef.current = now;
          const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
          void advanceRendition(delta > 0 ? "next" : "prev");
        }}
        onClick={(e) => {
          if (showHud && e.target === e.currentTarget) {
            setShowHud(false);
          }
        }}
      >
        {!viewerReady && (
          <div
            className="absolute inset-0 z-10 flex items-center justify-center"
            style={{ backgroundColor: colors.bg }}
          >
            <Loader2 className="h-8 w-8 animate-spin opacity-60" />
          </div>
        )}
        <div
          className={`relative h-full w-full overflow-hidden transition-all duration-300 ease-out ${
            showHud
              ? "rounded-2xl border shadow-2xl"
              : "rounded-none border-transparent shadow-none"
          }`}
          style={{
            perspective: "1600px",
            backgroundColor: colors.bg,
            borderColor: showHud ? colors.border : "transparent",
          }}
        >
          <div
            ref={viewerRef}
            className={`h-full w-full transition-[transform,opacity] duration-180 ease-[var(--ease-out)] ${
              viewerReady ? "opacity-100" : "opacity-0"
            } ${
              pageAnim === "left"
                ? "-translate-x-5 opacity-75"
                : pageAnim === "right"
                  ? "translate-x-5 opacity-75"
                  : "translate-x-0"
            }`}
          />

          {/* Premium Page-Curl Overlay (Pixel-Exact Page X peeling away to reveal Page Y underneath) */}
          {flipState && (
            <PageCurlOverlay
              snapshot={flipState.snapshot}
              spine={flipState.spine}
              curlProgress={curlProgress}
              themeColors={colors}
            />
          )}

          {/* Kindle Zoom-Out Tap-to-Resume Fullscreen Overlay (supports quick swipe between pages) */}
          {showHud && (
            <button
              type="button"
              aria-label="Return to fullscreen reading"
              onTouchStart={(e) => {
                const t = e.touches[0];
                if (t) hudSwipeRef.current = { x: t.clientX, y: t.clientY, swiped: false };
              }}
              onTouchEnd={(e) => {
                const start = hudSwipeRef.current;
                const t = e.changedTouches[0];
                if (!start || !t) return;
                const dx = t.clientX - start.x;
                const dy = t.clientY - start.y;
                if (Math.abs(dx) > 35 && Math.abs(dx) > Math.abs(dy)) {
                  start.swiped = true;
                  const goNext = isRtlBookRef.current ? dx > 0 : dx < 0;
                  void advanceRendition(goNext ? "next" : "prev");
                }
              }}
              onClick={() => {
                if (hudSwipeRef.current?.swiped) {
                  hudSwipeRef.current = null;
                  return;
                }
                setShowHud(false);
              }}
              className="absolute inset-0 z-10 cursor-pointer bg-transparent"
            />
          )}
        </div>

        {/* Desktop Hover Edge Zones (Outer 1/6 Left & Right = first half of first/last thirds) */}
        <button
          type="button"
          aria-label={isRtlBook ? "Next page" : "Previous page"}
          onClick={() => turnPage(isRtlBook ? "next" : "prev")}
          className={`group fixed left-0 z-10 hidden w-[16.67%] cursor-pointer items-center justify-start ps-3 opacity-0 transition-opacity duration-200 hover:opacity-100 md:flex ${
            showHud ? "top-14 bottom-14" : "inset-y-0"
          }`}
        >
          <span
            className="flex h-11 w-11 items-center justify-center rounded-full border shadow-md backdrop-blur-md transition-transform group-hover:scale-105 group-active:scale-95"
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.fg,
            }}
          >
            <ChevronLeft className="h-5 w-5" />
          </span>
        </button>
        <button
          type="button"
          aria-label={isRtlBook ? "Previous page" : "Next page"}
          onClick={() => turnPage(isRtlBook ? "prev" : "next")}
          className={`group fixed right-0 z-10 hidden w-[16.67%] cursor-pointer items-center justify-end pe-3 opacity-0 transition-opacity duration-200 hover:opacity-100 md:flex ${
            showHud ? "top-14 bottom-14" : "inset-y-0"
          }`}
        >
          <span
            className="flex h-11 w-11 items-center justify-center rounded-full border shadow-md backdrop-blur-md transition-transform group-hover:scale-105 group-active:scale-95"
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.fg,
            }}
          >
            <ChevronRight className="h-5 w-5" />
          </span>
        </button>
      </div>

      {/* Floating Cross-Device Whispersync Prompt */}
      {remoteSyncPrompt && (
        <div
          className="fixed inset-x-4 top-16 z-30 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs shadow-lg backdrop-blur-md"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <div className="flex min-w-0 items-center gap-2">
            {remoteSyncPrompt.platform === "tablet" ? (
              <Tablet className="h-4 w-4 shrink-0 text-primary" />
            ) : remoteSyncPrompt.platform === "desktop" ? (
              <Monitor className="h-4 w-4 shrink-0 text-primary" />
            ) : (
              <Smartphone className="h-4 w-4 shrink-0 text-primary" />
            )}
            <span className="truncate">
              <strong>{remoteSyncPrompt.deviceName}</strong> is at{" "}
              <strong>{remoteSyncPrompt.remotePct}%</strong> (here:{" "}
              {remoteSyncPrompt.localPct}%)
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              size="sm"
              className="h-7 px-2.5 text-xs"
              onClick={() => {
                renditionRef.current?.display(remoteSyncPrompt.remoteCfi);
                setProgressPct(remoteSyncPrompt.remotePct);
                progressPctRef.current = remoteSyncPrompt.remotePct;
                syncProgress(remoteSyncPrompt.remoteCfi, remoteSyncPrompt.remotePct);
                setRemoteSyncPrompt(null);
                toast.success(
                  `Synced to ${remoteSyncPrompt.deviceName} (${remoteSyncPrompt.remotePct}%)`
                );
              }}
            >
              Jump to {remoteSyncPrompt.remotePct}%
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              onClick={() => setRemoteSyncPrompt(null)}
              aria-label="Stay here"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}

      {/* Floating Kindle Location & Multi-Device Timeline */}
      {showHud && (
        <LocationTimelineStrip
          entries={timelineHistory}
          devices={otherDevices}
          currentPct={progressPct}
          surfaceColor={colors.surface}
          borderColor={colors.border}
          onJump={handleTimelineJump}
          onClearHistory={() => {
            setTimelineHistory([]);
            saveTimelineHistory(bookId, []);
            toast.success("Timeline history cleared");
          }}
        />
      )}

      {/* Bottom HUD with Interactive Progress Scrubber */}
      <footer
        className={`fixed inset-x-0 bottom-0 z-20 flex h-14 flex-col justify-center border-t px-4 text-xs transition-transform duration-200 ${
          showHud ? "translate-y-0" : "translate-y-full"
        }`}
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowHud((s) => !s)}
            className="hidden max-w-[28%] truncate opacity-80 sm:block"
            dir="auto"
          >
            {currentLabel || meta?.author || "Reading"}
          </button>

          <div className="relative flex flex-1 items-center">
            <Slider
              min={0}
              max={100}
              step={1}
              value={[progressPct]}
              onValueChange={([pct]) => {
                setProgressPct(pct);
              }}
              onValueCommit={([pct]) => {
                const book = bookRef.current;
                const rendition = renditionRef.current;
                if (book && rendition && book.locations.length() > 0) {
                  const cfi = book.locations.cfiFromPercentage(pct / 100);
                  if (cfi) rendition.display(cfi);
                }
              }}
              className="flex-1"
            />
            <LocationTimelineTrack
              entries={timelineHistory}
              devices={otherDevices}
              onJump={handleTimelineJump}
            />
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const currentMode = prefs.progressDisplay || "percent";
                const idx = PROGRESS_MODE_ORDER.indexOf(currentMode);
                const nextMode =
                  PROGRESS_MODE_ORDER[(idx + 1) % PROGRESS_MODE_ORDER.length];
                updatePref("progressDisplay", nextMode);
              }}
              title="Tap to cycle reading progress (Book %, Location, Chapter pages, Time left)"
              className="min-w-[3.25rem] cursor-pointer rounded-md px-2 py-1 text-end text-xs font-medium tabular-nums transition-colors hover:bg-accent/60"
            >
              {(() => {
                const mode = prefs.progressDisplay || "percent";
                const pagesLeftInCh = Math.max(
                  0,
                  readingMetrics.chapterTotal - readingMetrics.chapterPage
                );
                const minsLeftInCh = (pagesLeftInCh * secPerPage) / 60;
                const locsLeftInBook = Math.max(
                  0,
                  readingMetrics.totalLocations - readingMetrics.currentLocation
                );
                const minsLeftInBook = (locsLeftInBook * Math.max(35, secPerPage)) / 60;

                switch (mode) {
                  case "percent":
                    return <NumberFlow value={progressPct} suffix="%" />;
                  case "location":
                    return readingMetrics.totalLocations > 0
                      ? `Loc ${readingMetrics.currentLocation.toLocaleString()} / ${readingMetrics.totalLocations.toLocaleString()}`
                      : `${progressPct}%`;
                  case "chapter-pages":
                    return readingMetrics.chapterTotal > 0
                      ? `Ch. ${readingMetrics.chapterPage}/${readingMetrics.chapterTotal} · ${pagesLeftInCh} left`
                      : `${progressPct}%`;
                  case "time-chapter":
                    return readingMetrics.chapterTotal > 0
                      ? `~${formatRemainingMinutes(minsLeftInCh)} left in ch.`
                      : `${progressPct}%`;
                  case "time-book":
                    return readingMetrics.totalLocations > 0
                      ? `~${formatRemainingMinutes(minsLeftInBook)} left`
                      : `${progressPct}%`;
                  case "none":
                    return <span className="opacity-45">•••</span>;
                }
              })()}
            </button>
            <div className="flex items-center gap-0.5" dir="ltr">
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => turnPage(isRtlBook ? "next" : "prev")}
                title={isRtlBook ? "Next page" : "Previous page"}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => turnPage(isRtlBook ? "prev" : "next")}
                title={isRtlBook ? "Previous page" : "Next page"}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </footer>

      {/* TOC, Highlights (Filtered/Sorted) & Bookmarks Drawer */}
      <Drawer open={tocOpen} onOpenChange={setTocOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>{t("contentsHighlights")}</DrawerTitle>
            <Tabs
              value={tocTab}
              onValueChange={(v) =>
                setTocTab(v as "chapters" | "highlights" | "bookmarks")
              }
              className="mt-2 w-full"
            >
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="chapters">
                  {t("chapters")} ({toc.length})
                </TabsTrigger>
                <TabsTrigger value="highlights">
                  {t("highlights")} ({annotations.length})
                </TabsTrigger>
                <TabsTrigger value="bookmarks">
                  Bookmarks ({bookmarks.length})
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </DrawerHeader>
          <ScrollArea className="h-[55dvh] px-4 pb-6">
            {tocTab === "chapters" ? (
              <div className="space-y-1">
                {toc.map((item, idx) => {
                  const label = item.label.trim();
                  const rtl = isArabicText(label) || isRtlBook;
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
            ) : tocTab === "highlights" ? (
              <div className="space-y-3">
                {/* Color Filter & Sort Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setHighlightFilter("all")}
                      className={`cursor-pointer rounded-full border px-2 py-0.5 text-[11px] transition-all ${
                        highlightFilter === "all"
                          ? "border-primary bg-primary text-primary-foreground"
                          : "bg-muted/50 hover:bg-accent"
                      }`}
                    >
                      All
                    </button>
                    {resolvedConfig.colors.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setHighlightFilter(c.id)}
                        title={c.meaning}
                        className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition-all ${
                          highlightFilter === c.id
                            ? "border-primary bg-primary text-primary-foreground"
                            : "bg-muted/50 hover:bg-accent"
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-black/15"
                          style={{ backgroundColor: c.hex }}
                        />
                        <span className="max-w-[7rem] truncate">{c.meaning}</span>
                      </button>
                    ))}
                  </div>
                  <select
                    value={highlightSort}
                    onChange={(e) =>
                      setHighlightSort(e.target.value as "newest" | "oldest" | "color")
                    }
                    className="h-7 rounded-md border border-input bg-background px-2 text-xs"
                  >
                    <option value="newest">Newest</option>
                    <option value="oldest">Oldest</option>
                    <option value="color">By Color</option>
                  </select>
                </div>

                <div className="space-y-2">
                  {[...annotations]
                    .filter((a) =>
                      highlightFilter === "all"
                        ? true
                        : (a.colorCode || "yellow") === highlightFilter
                    )
                    .sort((a, b) => {
                      if (highlightSort === "color") {
                        return (a.colorCode || "yellow").localeCompare(
                          b.colorCode || "yellow"
                        );
                      }
                      return highlightSort === "oldest" ? 1 : -1;
                    })
                    .map((ann) => {
                      const rtl = isArabicText(ann.highlightedText) || isRtlBook;
                      const colorInfo = resolveColorLabel(
                        ann.colorCode,
                        resolvedConfig.colors
                      );
                      const barColor = hexToRgba(colorInfo.hex, 0.85);
                      return (
                        <div
                          key={ann.id}
                          data-swallow-target
                          className="flex items-start justify-between gap-2 rounded-xl border p-3"
                          style={{ borderInlineStartWidth: "4px", borderInlineStartColor: barColor }}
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
                            {ann.handwrittenData && (
                              <HandwritingPreview
                                data={ann.handwrittenData}
                                isDark={colors.isDark}
                              />
                            )}
                          </button>
                          <div className="flex shrink-0 items-center gap-0.5">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground hover:text-primary"
                              title="Edit text / handwritten note"
                              onClick={() => setEditingAnnotation(ann)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground hover:text-primary"
                              title="Export quote as PNG"
                              onClick={() =>
                                setQuoteExportTarget({
                                  text: ann.highlightedText,
                                  hex: colorInfo.hex,
                                })
                              }
                            >
                              <ImageIcon className="h-4 w-4" />
                            </Button>
                            <DeleteSwallowButton
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground hover:text-destructive"
                              onDelete={() => handleDeleteAnnotation(ann)}
                            />
                          </div>
                        </div>
                      );
                    })}
                  {annotations.length === 0 && (
                    <p className="py-8 text-center text-sm text-muted-foreground">
                      Select any text while reading to highlight or add a note.
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {bookmarks.map((bm) => {
                  const isEditing = editingBookmarkId === bm.id;
                  return (
                    <div
                      key={bm.id}
                      data-swallow-target
                      className="flex items-center justify-between gap-2 rounded-xl border p-3"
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
                          <button
                            type="button"
                            onClick={() => {
                              renditionRef.current?.display(bm.cfi);
                              setTocOpen(false);
                            }}
                            className="min-w-0 flex-1 text-start"
                          >
                            <div className="flex items-center gap-2">
                              <Bookmark className="h-4 w-4 shrink-0 fill-amber-500 text-amber-500" />
                              <span className="truncate text-sm font-medium" dir="auto">
                                {bm.label || bm.chapterTitle || "Bookmarked Page"}
                              </span>
                            </div>
                            <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                              <Badge variant="secondary" className="text-[10px]">
                                {Math.round(bm.progressPercentage)}%
                              </Badge>
                              {bm.label && bm.chapterTitle && (
                                <span className="truncate" dir="auto">
                                  {bm.chapterTitle}
                                </span>
                              )}
                              <span className="shrink-0">
                                {new Date(bm.createdAt).toLocaleDateString()}
                              </span>
                            </div>
                          </button>
                          <div className="flex shrink-0 items-center gap-0.5">
                            <Button
                              variant="ghost"
                              size="icon"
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
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                              onDelete={() => handleDeleteBookmark(bm.id)}
                            />
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
                {bookmarks.length === 0 && (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    Tap the Bookmark icon in the top bar to save pages here.
                  </p>
                )}
              </div>
            )}
          </ScrollArea>
        </DrawerContent>
      </Drawer>

      {/* Advanced Typography, Spacing, Reset & Full Google Fonts Catalog Drawer */}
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
              {/* Reading Mode (Paginated vs Scrolled) */}
              <div className="space-y-2">
                <span className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Reading Mode
                </span>
                <Tabs
                  value={prefs.flow}
                  onValueChange={(v) => {
                    const nextFlow = v as "paginated" | "scrolled-doc";
                    updatePref("flow", nextFlow);
                    renditionRef.current?.flow(nextFlow);
                  }}
                >
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="paginated">Paginated (Swipe / Wheel)</TabsTrigger>
                    <TabsTrigger value="scrolled-doc">Scrolled (Scrollbar)</TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>

              {prefs.flow === "paginated" && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Page Turn Animation (This Book)
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      Global: {globalSettings.pageTurnAnimation ? "On" : "Off"}
                    </span>
                  </div>
                  <Tabs
                    value={
                      bookSettings.pageTurnAnimation === null
                        ? "global"
                        : bookSettings.pageTurnAnimation
                          ? "on"
                          : "off"
                    }
                    onValueChange={(v) =>
                      handleUpdateBookSettings({
                        ...bookSettings,
                        pageTurnAnimation: v === "global" ? null : v === "on",
                      })
                    }
                  >
                    <TabsList className="grid w-full grid-cols-3">
                      <TabsTrigger value="global">Follow Global</TabsTrigger>
                      <TabsTrigger value="on">On</TabsTrigger>
                      <TabsTrigger value="off">Off</TabsTrigger>
                    </TabsList>
                  </Tabs>
                  {resolvedConfig.pageTurnAnimation && (
                    <Tabs
                      value={prefs.pageTurnStyle === "slide" ? "slide" : "flip"}
                      onValueChange={(v) =>
                        updatePref("pageTurnStyle", v as PageTurnStyle)
                      }
                    >
                      <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="flip">Book Flip (3D)</TabsTrigger>
                        <TabsTrigger value="slide">Slide</TabsTrigger>
                      </TabsList>
                    </Tabs>
                  )}
                </div>
              )}

              {/* Visible Reading Clock (Per-Book Override) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Reading Clock (This Book)
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    Global: {globalSettings.showClock ? "On" : "Off"}
                  </span>
                </div>
                <Tabs
                  value={
                    bookSettings.showClock === null
                      ? "global"
                      : bookSettings.showClock
                        ? "on"
                        : "off"
                  }
                  onValueChange={(v) =>
                    handleUpdateBookSettings({
                      ...bookSettings,
                      showClock: v === "global" ? null : v === "on",
                    })
                  }
                >
                  <TabsList className="grid w-full grid-cols-3">
                    <TabsTrigger value="global">Follow Global</TabsTrigger>
                    <TabsTrigger value="on">Show</TabsTrigger>
                    <TabsTrigger value="off">Hide</TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>

              {/* Default Note Mode (Per-Book Override) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Default Note Mode (This Book)
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    Global: {globalSettings.defaultNoteMode === "handwritten" ? "Handwritten" : "Text"}
                  </span>
                </div>
                <Tabs
                  value={bookSettings.defaultNoteMode || "global"}
                  onValueChange={(v) =>
                    handleUpdateBookSettings({
                      ...bookSettings,
                      defaultNoteMode:
                        v === "global" ? null : (v as "text" | "handwritten"),
                    })
                  }
                >
                  <TabsList className="grid w-full grid-cols-3">
                    <TabsTrigger value="global">Follow Global</TabsTrigger>
                    <TabsTrigger value="text">Text</TabsTrigger>
                    <TabsTrigger value="handwritten">Handwritten</TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>

              {/* Kindle Reading Progress Display */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Reading Progress (Footer)
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    Tap footer to cycle
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {(
                    [
                      { id: "percent", label: "Book %" },
                      { id: "location", label: "Location" },
                      { id: "chapter-pages", label: "Chapter Pages" },
                      { id: "time-chapter", label: "Time in Chapter" },
                      { id: "time-book", label: "Time in Book" },
                      { id: "none", label: "None" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updatePref("progressDisplay", opt.id)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        (prefs.progressDisplay || "percent") === opt.id
                          ? "border-primary bg-primary/10 text-foreground"
                          : "border-border bg-background text-muted-foreground hover:bg-accent"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-muted/40 px-3 py-2 text-[11px] tabular-nums text-muted-foreground">
                  <span>{progressPct}% of book</span>
                  {readingMetrics.totalLocations > 0 && (
                    <span>
                      Loc {readingMetrics.currentLocation.toLocaleString()} /{" "}
                      {readingMetrics.totalLocations.toLocaleString()}
                    </span>
                  )}
                  {readingMetrics.chapterTotal > 0 && (
                    <span>
                      Ch. {readingMetrics.chapterPage}/{readingMetrics.chapterTotal} (
                      {Math.max(0, readingMetrics.chapterTotal - readingMetrics.chapterPage)} left)
                    </span>
                  )}
                  {readingMetrics.chapterTotal > 0 && (
                    <span>
                      ~
                      {formatRemainingMinutes(
                        (Math.max(0, readingMetrics.chapterTotal - readingMetrics.chapterPage) *
                          secPerPage) /
                          60
                      )}{" "}
                      in ch.
                    </span>
                  )}
                  {readingMetrics.totalLocations > 0 && (
                    <span>
                      ~
                      {formatRemainingMinutes(
                        (Math.max(
                          0,
                          readingMetrics.totalLocations - readingMetrics.currentLocation
                        ) *
                          Math.max(35, secPerPage)) /
                          60
                      )}{" "}
                      in book
                    </span>
                  )}
                </div>
              </div>

              <Separator />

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
                      onClick={() => updatePref("theme", th)}
                      className={`cursor-pointer rounded-xl border py-2.5 text-xs font-medium transition-all ${
                        prefs.theme === th ? "ring-2 ring-primary" : ""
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

              <Separator />

              {/* Full Google Fonts Catalog (~1,700+ fonts) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    {t("googleFont")} {totalFontsCount > 0 ? `(${totalFontsCount.toLocaleString()})` : ""}
                  </span>
                  <Badge variant="secondary">{prefs.googleFont}</Badge>
                </div>

                <Tabs
                  value={fontSubset}
                  onValueChange={(v) => setFontSubset(v as "all" | "arabic" | "latin")}
                >
                  <TabsList className="grid w-full grid-cols-3">
                    <TabsTrigger value="all">All Fonts</TabsTrigger>
                    <TabsTrigger value="arabic">Arabic</TabsTrigger>
                    <TabsTrigger value="latin">English / Latin</TabsTrigger>
                  </TabsList>
                </Tabs>

                <div className="relative">
                  <Search className="pointer-events-none absolute start-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={fontSearch}
                    onChange={(e) => setFontSearch(e.target.value)}
                    placeholder={
                      useArabicFontPreview
                        ? "Search Arabic Google Fonts..."
                        : "Search Google Fonts..."
                    }
                    className="ps-9 pe-9"
                  />
                  {fontsLoading && (
                    <Loader2 className="absolute end-3 top-3 h-4 w-4 animate-spin text-muted-foreground" />
                  )}
                </div>

                {/* Live Font Preview Card */}
                <div
                  className="rounded-xl border px-3.5 py-3 transition-colors"
                  style={{
                    backgroundColor: colors.bg,
                    color: colors.fg,
                    borderColor: colors.border,
                  }}
                >
                  <div className="mb-1.5 flex items-center justify-between text-[11px] opacity-65">
                    <span>
                      {hoveredFont ? `Preview: ${hoveredFont}` : `Active: ${prefs.googleFont}`}
                    </span>
                    <span>{useArabicFontPreview ? "العربية" : "English"}</span>
                  </div>
                  <p
                    dir={useArabicFontPreview ? "rtl" : "ltr"}
                    className="line-clamp-2 text-base"
                    style={{
                      fontFamily: `'${hoveredFont || prefs.googleFont}', ${
                        useArabicFontPreview ? "'Amiri', serif" : "sans-serif"
                      }`,
                      lineHeight: Math.min(2, Math.max(1.3, prefs.lineHeight)),
                    }}
                  >
                    {fontPreviewSample}
                  </p>
                </div>

                {/* Scrollable Font List with Live Typeface Preview per Row */}
                <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-xl border bg-muted/30 p-2">
                  {fontCatalog.map((font) => {
                    const isSelected = prefs.googleFont === font.family;
                    return (
                      <button
                        key={font.family}
                        type="button"
                        onClick={() => updatePref("googleFont", font.family)}
                        onMouseEnter={() => setHoveredFont(font.family)}
                        onMouseLeave={() => setHoveredFont(null)}
                        onFocus={() => setHoveredFont(font.family)}
                        onBlur={() => setHoveredFont(null)}
                        className={`flex w-full cursor-pointer flex-col gap-1 rounded-lg border px-3 py-2 text-start transition-colors ${
                          isSelected
                            ? "border-primary bg-primary/10 text-foreground"
                            : "border-transparent bg-background hover:border-border hover:bg-accent/60"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold">
                            {font.family}
                          </span>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                              {font.category}
                            </span>
                            {isSelected && (
                              <Check className="h-3.5 w-3.5 text-primary" />
                            )}
                          </div>
                        </div>
                        <span
                          dir={useArabicFontPreview ? "rtl" : "ltr"}
                          className="truncate text-sm opacity-85"
                          style={{
                            fontFamily: `'${font.family}', ${
                              useArabicFontPreview ? "'Amiri', serif" : "sans-serif"
                            }`,
                          }}
                        >
                          {fontPreviewSample}
                        </span>
                      </button>
                    );
                  })}
                  {!fontsLoading && fontCatalog.length === 0 && (
                    <p className="w-full py-4 text-center text-xs text-muted-foreground">
                      No matching Google Fonts.
                    </p>
                  )}
                </div>
              </div>

              <Separator />

              {/* Font Size (shadcn Slider) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium uppercase tracking-wider text-muted-foreground">
                    {t("fontSize")}
                  </span>
                  <span className="font-medium tabular-nums">{prefs.fontSize}%</span>
                </div>
                <div className="flex items-center gap-3">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => updatePref("fontSize", Math.max(75, prefs.fontSize - 10))}
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </Button>
                  <Slider
                    min={75}
                    max={220}
                    step={5}
                    value={[prefs.fontSize]}
                    onValueChange={([v]) => updatePref("fontSize", v)}
                    className="flex-1"
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => updatePref("fontSize", Math.min(220, prefs.fontSize + 10))}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              {/* Line Spacing */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium uppercase tracking-wider text-muted-foreground">
                    {t("lineSpacing")}
                  </span>
                  <span className="font-medium tabular-nums">{prefs.lineHeight.toFixed(1)}</span>
                </div>
                <Slider
                  min={1.2}
                  max={2.6}
                  step={0.1}
                  value={[prefs.lineHeight]}
                  onValueChange={([v]) => updatePref("lineHeight", v)}
                />
              </div>

              {/* Word Spacing */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium uppercase tracking-wider text-muted-foreground">
                    {t("wordSpacing")}
                  </span>
                  <span className="font-medium tabular-nums">{prefs.wordSpacing}px</span>
                </div>
                <Slider
                  min={-2}
                  max={12}
                  step={1}
                  value={[prefs.wordSpacing]}
                  onValueChange={([v]) => updatePref("wordSpacing", v)}
                />
              </div>

              {/* Character Spacing */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium uppercase tracking-wider text-muted-foreground">
                    {t("charSpacing")}
                  </span>
                  <span className="font-medium tabular-nums">{prefs.letterSpacing}px</span>
                </div>
                <Slider
                  min={-1}
                  max={6}
                  step={0.5}
                  value={[prefs.letterSpacing]}
                  onValueChange={([v]) => updatePref("letterSpacing", v)}
                />
              </div>

              {/* Page Margins */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium uppercase tracking-wider text-muted-foreground">
                    {t("pageMargins")}
                  </span>
                  <span className="font-medium tabular-nums">{prefs.margin}px</span>
                </div>
                <Slider
                  min={0}
                  max={48}
                  step={4}
                  value={[prefs.margin]}
                  onValueChange={([v]) => updatePref("margin", v)}
                />
              </div>
            </div>
          </ScrollArea>
        </DrawerContent>
      </Drawer>

      {/* Live Local In-Book Search Drawer */}
      <Drawer open={searchOpen} onOpenChange={setSearchOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>{t("searchInBook")}</DrawerTitle>
            <DrawerDescription>Live offline search inside this book as you type.</DrawerDescription>
          </DrawerHeader>
          <div className="relative px-4 pb-3">
            <Search className="pointer-events-none absolute start-7 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              value={localQuery}
              onChange={(e) => setLocalQuery(e.target.value)}
              placeholder="Type to search in book..."
              className="ps-9 pe-9"
              dir="auto"
              autoFocus
            />
            {localSearching && (
              <Loader2 className="absolute end-7 top-3 h-4 w-4 animate-spin text-muted-foreground" />
            )}
          </div>
          <ScrollArea className="h-[50dvh] px-4 pb-6">
            <div className="space-y-2">
              {localResults.map((hit, i) => {
                const rtl = isArabicText(hit.excerpt) || isRtlBook;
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
                    <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                      {hit.chapterTitle && (
                        <Badge variant="secondary" className="text-[10px]">
                          {hit.chapterTitle}
                        </Badge>
                      )}
                      {hit.locationPct !== null && (
                        <Badge variant="outline" className="text-[10px]">
                          Loc {hit.locationPct}%
                        </Badge>
                      )}
                    </div>
                    <p className="leading-relaxed">{hit.excerpt}</p>
                  </button>
                );
              })}
              {!localSearching && localQuery.trim().length < 2 && (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Start typing (2+ characters) to search live inside this book.
                </p>
              )}
              {!localSearching && localQuery.trim().length >= 2 && localResults.length === 0 && (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No matches found for &ldquo;{localQuery}&rdquo;.
                </p>
              )}
            </div>
          </ScrollArea>
        </DrawerContent>
      </Drawer>

      {/* Selection Drawer: Multi-Dictionary (1-2 words) + Google Translate + Explain AI + Highlight */}
      <Drawer open={selectionOpen} onOpenChange={handleSelectionDrawerChange}>
        <DrawerContent className="flex max-h-[85dvh] flex-col">
          <DrawerHeader className="shrink-0">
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
              {selectedText.trim().split(/\s+/).filter(Boolean).length <= 2
                ? "Offline & live dictionary, translation, AI explanation, and highlighting"
                : "Online translation, AI explanation, highlighting, and quote export"}
            </DrawerDescription>
          </DrawerHeader>

          <div
            data-vaul-no-drag
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-8"
          >
            <div className="space-y-3">
              {/* Online Google Translate Card */}
              <div className="rounded-xl border bg-muted/40 p-3">
                <div className="mb-1 flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <Languages className="h-3.5 w-3.5" />
                    {t("onlineTranslation")}
                  </span>
                  {translating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    !onlineTranslation && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="h-7 px-2.5 text-xs"
                        onClick={handleTranslateSelection}
                      >
                        <Languages className="h-3 w-3" />
                        Translate
                      </Button>
                    )
                  )}
                </div>
                {onlineTranslation ? (
                  <p className="text-sm font-medium" dir="auto">
                    {onlineTranslation}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {translating
                      ? "Translating..."
                      : "Click Translate to translate this passage."}
                  </p>
                )}
              </div>

              {/* Multi-Dictionary Card (1-2 words only) */}
              {selectedText.trim().split(/\s+/).filter(Boolean).length <= 2 && (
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
              )}

              {/* Explain with AI Card (BYOK) */}
              <div className="space-y-2 rounded-xl border bg-muted/40 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Bot className="h-3.5 w-3.5 text-primary" />
                    Explain with AI
                  </span>
                  <div className="inline-flex items-center">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="h-7 rounded-e-none px-2.5 text-xs"
                      disabled={explainingAi}
                      onClick={() => handleExplainSelection()}
                    >
                      {explainingAi ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Sparkles className="h-3 w-3" />
                      )}
                      <span>{explainingAi ? "Explaining..." : "Explain"}</span>
                    </Button>
                    {globalSettings.aiConfig.explainStyles.filter((s) => s.enabled).length > 1 && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            className="h-7 rounded-s-none border-s px-1.5"
                            disabled={explainingAi}
                            aria-label="Choose explanation style"
                          >
                            <ChevronDown className="h-3 w-3" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {globalSettings.aiConfig.explainStyles
                            .filter((s) => s.enabled)
                            .map((s) => (
                              <DropdownMenuItem
                                key={s.id}
                                onClick={() => handleExplainSelection(s.id)}
                              >
                                {s.name}
                                {s.id === globalSettings.aiConfig.defaultExplainStyleId
                                  ? " (Default)"
                                  : ""}
                              </DropdownMenuItem>
                            ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </div>

                {aiExplanation && (
                  <div className="space-y-2 rounded-lg border bg-background/80 p-2.5">
                    <p
                      className="whitespace-pre-wrap text-sm leading-relaxed"
                      dir="auto"
                    >
                      {aiExplanation}
                    </p>
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs"
                        onClick={() => {
                          navigator.clipboard?.writeText(aiExplanation).catch(() => {});
                          toast.success("Copied explanation");
                        }}
                      >
                        <Copy className="h-3 w-3" />
                        Copy
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-xs"
                        onClick={() => {
                          setSelectionNoteMode("text");
                          setNoteInput((prev) =>
                            prev.trim()
                              ? `${prev.trim()}\n\n${aiExplanation}`
                              : aiExplanation
                          );
                          toast.success("Inserted into note");
                        }}
                      >
                        Insert into Note
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {/* Highlight & Note Section */}
              <div className="space-y-3 rounded-xl border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Highlighter className="h-3.5 w-3.5" />
                    {t("highlightColor")}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {resolvedConfig.colors.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        aria-label={`Highlight ${c.name}: ${c.meaning}`}
                        title={`${c.name} — ${c.meaning}`}
                        onClick={() => setHighlightColor(c.id)}
                        className={`h-7 w-7 cursor-pointer rounded-full border-2 transition-transform ${
                          highlightColor === c.id
                            ? "scale-110 border-foreground"
                            : "border-transparent"
                        }`}
                        style={{ backgroundColor: c.hex }}
                      />
                    ))}
                  </div>
                </div>
                {(() => {
                  const activeColor = resolveColorLabel(
                    highlightColor,
                    resolvedConfig.colors
                  );
                  return (
                    <div className="flex items-center justify-between rounded-lg bg-muted/40 px-2.5 py-1.5 text-xs">
                      <span className="flex items-center gap-1.5 font-medium">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: activeColor.hex }}
                        />
                        {activeColor.name}
                      </span>
                      <span className="truncate text-muted-foreground" dir="auto">
                        {activeColor.meaning}
                      </span>
                    </div>
                  );
                })()}
                <Tabs
                  value={selectionNoteMode}
                  onValueChange={(v) =>
                    setSelectionNoteMode(v as "text" | "handwritten")
                  }
                >
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="text" className="gap-1.5 text-xs">
                      <Type className="h-3.5 w-3.5" />
                      Text Note {noteInput.trim() ? "•" : ""}
                    </TabsTrigger>
                    <TabsTrigger value="handwritten" className="gap-1.5 text-xs">
                      <PenTool className="h-3.5 w-3.5" />
                      Handwritten {handwritingInput ? "•" : ""}
                    </TabsTrigger>
                  </TabsList>
                </Tabs>

                {selectionNoteMode === "text" ? (
                  <div className="space-y-2">
                    <Input
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Optional note for this highlight..."
                      dir="auto"
                    />
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant={selectionDictation.isRecording ? "destructive" : "outline"}
                        className="h-7 px-2 text-xs"
                        onClick={selectionDictation.toggle}
                        disabled={selectionDictation.isTranscribing}
                        title="Dictate note (BYOK)"
                      >
                        {selectionDictation.isTranscribing ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : selectionDictation.isRecording ? (
                          <Square className="h-3 w-3 fill-current" />
                        ) : (
                          <Mic className="h-3 w-3" />
                        )}
                        <span>
                          {selectionDictation.isTranscribing
                            ? "Transcribing..."
                            : selectionDictation.isRecording
                              ? "Stop"
                              : "Dictate"}
                        </span>
                      </Button>

                      <div className="inline-flex items-center">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 rounded-e-none px-2 text-xs"
                          disabled={improvingNote || !noteInput.trim()}
                          onClick={() => handleImproveSelectionNote()}
                          title="Improve writing with default AI style"
                        >
                          {improvingNote ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Wand2 className="h-3 w-3" />
                          )}
                          <span>Improve</span>
                        </Button>
                        {globalSettings.aiConfig.improveStyles.filter((s) => s.enabled)
                          .length > 1 && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 rounded-s-none border-s-0 px-1.5"
                                disabled={improvingNote || !noteInput.trim()}
                                aria-label="Choose improve writing style"
                              >
                                <ChevronDown className="h-3 w-3" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start">
                              {globalSettings.aiConfig.improveStyles
                                .filter((s) => s.enabled)
                                .map((s) => (
                                  <DropdownMenuItem
                                    key={s.id}
                                    onClick={() => handleImproveSelectionNote(s.id)}
                                  >
                                    {s.name}
                                    {s.id ===
                                    globalSettings.aiConfig.defaultImproveStyleId
                                      ? " (Default)"
                                      : ""}
                                  </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <HandwritingCanvas
                    value={handwritingInput}
                    onChange={setHandwritingInput}
                    isDark={colors.isDark}
                  />
                )}
                <div className="flex gap-2">
                  <Button size="sm" onClick={handleSaveHighlight} className="flex-1">
                    <Highlighter className="h-4 w-4" />
                    {t("saveHighlight")}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const activeHex = resolveColorHex(
                        highlightColor,
                        resolvedConfig.colors
                      );
                      setQuoteExportTarget({ text: selectedText, hex: activeHex });
                    }}
                  >
                    <ImageIcon className="h-4 w-4" />
                    Quote PNG
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </DrawerContent>
      </Drawer>

      {/* Page Flip Chapter Card Grid View */}
      <PageFlipGrid
        open={pageFlipOpen}
        onClose={() => setPageFlipOpen(false)}
        book={bookRef.current}
        toc={toc}
        currentPct={progressPct}
        isRtl={isRtlBook}
        googleFont={prefs.googleFont}
        themeColors={colors}
        onSelectPage={(href, approxPct, chapterTitle) => {
          const book = bookRef.current;
          const rendition = renditionRef.current;
          if (!rendition) return;
          if (currentCfiRef.current) {
            pushTimelinePoint(
              currentCfiRef.current,
              progressPctRef.current,
              currentLabelRef.current
            );
          }
          if (book && book.locations.length() > 0 && approxPct > 0) {
            const cfi = book.locations.cfiFromPercentage(approxPct / 100);
            if (cfi) {
              rendition.display(cfi);
              toast.success(`Jumped to ${chapterTitle} (${approxPct}%)`);
              return;
            }
          }
          rendition.display(href);
        }}
      />

      {/* Dual-Tab Text & Handwritten Note Editor Drawer */}
      <NoteEditorDrawer
        open={Boolean(editingAnnotation)}
        onOpenChange={(open) => {
          if (!open) setEditingAnnotation(null);
        }}
        highlightedText={editingAnnotation?.highlightedText || ""}
        initialText={editingAnnotation?.noteContent || null}
        initialHandwriting={editingAnnotation?.handwrittenData || null}
        initialColorCode={editingAnnotation?.colorCode || "yellow"}
        colors={resolvedConfig.colors}
        defaultMode={resolvedConfig.defaultNoteMode}
        aiConfig={globalSettings.aiConfig}
        isDark={colors.isDark}
        onSave={async (data) => {
          if (!editingAnnotation) return;
          await handleUpdateAnnotationNote(editingAnnotation, data);
        }}
        onDelete={async () => {
          if (!editingAnnotation) return;
          await handleDeleteAnnotation(editingAnnotation);
        }}
        onExportQuote={(hex) => {
          if (!editingAnnotation) return;
          setQuoteExportTarget({
            text: editingAnnotation.highlightedText,
            hex,
          });
        }}
      />

      {/* Quote-to-PNG Export Studio */}
      <QuoteExportDialog
        open={Boolean(quoteExportTarget)}
        onOpenChange={(open) => {
          if (!open) setQuoteExportTarget(null);
        }}
        quote={quoteExportTarget?.text || ""}
        bookTitle={meta?.title || "Book"}
        bookAuthor={meta?.author || null}
        googleFont={prefs.googleFont}
        highlightHex={quoteExportTarget?.hex}
      />

      {/* Highlight Color Legend & Custom Colors Drawer */}
      <ColorLegendDrawer
        open={legendOpen}
        onOpenChange={setLegendOpen}
        bookTitle={meta?.title || "Book"}
        resolvedColors={resolvedConfig.colors}
        globalSettings={globalSettings}
        bookSettings={bookSettings}
        onUpdateGlobalSettings={handleUpdateGlobalSettings}
        onUpdateBookSettings={handleUpdateBookSettings}
      />

      {/* Kindle-Style Footnote Pop-up Drawer */}
      <Drawer
        open={Boolean(activeFootnote)}
        onOpenChange={(open) => {
          if (!open) setActiveFootnote(null);
        }}
      >
        <DrawerContent>
          <DrawerHeader>
            <div className="flex items-center justify-between gap-2">
              <DrawerTitle dir="auto">
                {isRtlBook || isArabicText(activeFootnote?.content || "")
                  ? `حاشية ${activeFootnote?.label || ""}`
                  : `Footnote ${activeFootnote?.label || ""}`}
              </DrawerTitle>
              <Badge variant="secondary">{activeFootnote?.label}</Badge>
            </div>
          </DrawerHeader>
          <ScrollArea className="max-h-[55dvh] px-4 pb-6">
            <p
              dir={
                isRtlBook || isArabicText(activeFootnote?.content || "")
                  ? "rtl"
                  : "ltr"
              }
              className="text-start text-base leading-relaxed"
              style={{ fontFamily: `"${prefs.googleFont}", Georgia, serif` }}
            >
              {activeFootnote?.content}
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              {activeFootnote?.href && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const href = activeFootnote.href;
                    setActiveFootnote(null);
                    renditionRef.current?.display(href);
                  }}
                >
                  Jump to Note
                </Button>
              )}
              <Button size="sm" onClick={() => setActiveFootnote(null)}>
                Close
              </Button>
            </div>
          </ScrollArea>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
