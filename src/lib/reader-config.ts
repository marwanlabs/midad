import {
  DEFAULT_AI_CONFIG,
  sanitizeAiConfig,
  type AiConfig,
} from "@/lib/ai-config";

export type NoteMode = "text" | "handwritten";
export type ClockFormat = "12h" | "24h";
export type PageTurnStyleOption = "flip" | "slide";

export interface HighlightColorDef {
  id: string;
  name: string;
  hex: string;
  meaning: string;
  isDefault?: boolean;
}

export interface BookColorOverrides {
  meaningOverrides?: Record<string, string>;
  customColors?: HighlightColorDef[];
  hiddenColorIds?: string[];
}

export interface ResolvedHighlightColor extends HighlightColorDef {
  source: "global" | "book-override" | "book-custom";
  globalMeaning?: string;
}

export interface UserReaderSettings {
  highlightColors: HighlightColorDef[];
  showClock: boolean;
  clockFormat: ClockFormat;
  pageTurnAnimation: boolean;
  pageTurnStyle: PageTurnStyleOption;
  volumeKeyTurn: boolean;
  volumeKeyInvert: boolean;
  defaultNoteMode: NoteMode;
  maxRecentLocations: number;
  aiConfig: AiConfig;
}

export interface BookReaderSettings {
  highlightColorOverrides: BookColorOverrides | null;
  showClock: boolean | null;
  pageTurnAnimation: boolean | null;
  defaultNoteMode: NoteMode | null;
}

export interface ResolvedBookConfig {
  colors: ResolvedHighlightColor[];
  showClock: boolean;
  clockFormat: ClockFormat;
  pageTurnAnimation: boolean;
  pageTurnStyle: PageTurnStyleOption;
  volumeKeyTurn: boolean;
  volumeKeyInvert: boolean;
  defaultNoteMode: NoteMode;
  maxRecentLocations: number;
  aiConfig: AiConfig;
}

export const DEFAULT_HIGHLIGHT_COLORS: HighlightColorDef[] = [
  {
    id: "yellow",
    name: "Yellow",
    hex: "#FDE047",
    meaning: "Quick Notes & General",
    isDefault: true,
  },
  {
    id: "green",
    name: "Green",
    hex: "#86EFAC",
    meaning: "Key Concepts & Insights",
    isDefault: true,
  },
  {
    id: "blue",
    name: "Blue",
    hex: "#93C5FD",
    meaning: "Questions & Research",
    isDefault: true,
  },
  {
    id: "pink",
    name: "Pink",
    hex: "#F9A8D4",
    meaning: "Memorable Quotes",
    isDefault: true,
  },
  {
    id: "red",
    name: "Red",
    hex: "#FCA5A5",
    meaning: "Mandatory & Critical",
    isDefault: true,
  },
];

export const DEFAULT_USER_READER_SETTINGS: UserReaderSettings = {
  highlightColors: DEFAULT_HIGHLIGHT_COLORS,
  showClock: false,
  clockFormat: "12h",
  pageTurnAnimation: true,
  pageTurnStyle: "flip",
  volumeKeyTurn: false,
  volumeKeyInvert: false,
  defaultNoteMode: "text",
  maxRecentLocations: 5,
  aiConfig: DEFAULT_AI_CONFIG,
};

export const EMPTY_BOOK_READER_SETTINGS: BookReaderSettings = {
  highlightColorOverrides: null,
  showClock: null,
  pageTurnAnimation: null,
  defaultNoteMode: null,
};

const GLOBAL_SETTINGS_CACHE_KEY = "maktaba-user-reader-settings-v1";
const bookSettingsCacheKey = (bookId: string) =>
  `maktaba-book-reader-settings-v1-${bookId}`;

export function clampMaxRecentLocations(val: unknown): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return 5;
  return Math.max(1, Math.min(20, n));
}

export function normalizeHex(input: string, fallback = "#FDE047"): string {
  const cleaned = input.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) return cleaned.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(cleaned)) {
    const [, r, g, b] = cleaned;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

export function hexToRgba(hex: string, alpha = 0.45): string {
  const normalized = normalizeHex(hex);
  const r = parseInt(normalized.slice(1, 3), 16);
  const g = parseInt(normalized.slice(3, 5), 16);
  const b = parseInt(normalized.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function sanitizeHighlightColors(raw: unknown): HighlightColorDef[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_HIGHLIGHT_COLORS.map((c) => ({ ...c }));
  }
  const seen = new Set<string>();
  const result: HighlightColorDef[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === "string" ? obj.id.trim().slice(0, 50) : "";
    const name = typeof obj.name === "string" ? obj.name.trim().slice(0, 40) : "";
    const hex = typeof obj.hex === "string" ? normalizeHex(obj.hex) : "";
    const meaning =
      typeof obj.meaning === "string" ? obj.meaning.trim().slice(0, 120) : "";
    if (!id || !hex || seen.has(id)) continue;
    seen.add(id);
    result.push({
      id,
      name: name || hex,
      hex,
      meaning: meaning || name || "Highlight",
      isDefault: Boolean(obj.isDefault),
    });
  }
  return result.length > 0
    ? result
    : DEFAULT_HIGHLIGHT_COLORS.map((c) => ({ ...c }));
}

export function sanitizeBookColorOverrides(raw: unknown): BookColorOverrides | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const meaningOverrides: Record<string, string> = {};
  if (obj.meaningOverrides && typeof obj.meaningOverrides === "object") {
    for (const [k, v] of Object.entries(obj.meaningOverrides as Record<string, unknown>)) {
      if (typeof v === "string" && v.trim()) {
        meaningOverrides[k] = v.trim().slice(0, 120);
      }
    }
  }
  const customColors: HighlightColorDef[] = Array.isArray(obj.customColors)
    ? sanitizeHighlightColors(obj.customColors).filter(
        (c) => !DEFAULT_HIGHLIGHT_COLORS.some((d) => d.id === c.id)
      )
    : [];
  const hiddenColorIds: string[] = Array.isArray(obj.hiddenColorIds)
    ? obj.hiddenColorIds.filter((x): x is string => typeof x === "string")
    : [];

  if (
    Object.keys(meaningOverrides).length === 0 &&
    customColors.length === 0 &&
    hiddenColorIds.length === 0
  ) {
    return null;
  }
  return { meaningOverrides, customColors, hiddenColorIds };
}

export function resolveBookColors(
  globalColors: HighlightColorDef[],
  overrides: BookColorOverrides | null | undefined
): ResolvedHighlightColor[] {
  const hidden = new Set(overrides?.hiddenColorIds || []);
  const meaningOverrides = overrides?.meaningOverrides || {};
  const resolved: ResolvedHighlightColor[] = [];

  for (const c of globalColors) {
    if (hidden.has(c.id)) continue;
    const overrideMeaning = meaningOverrides[c.id];
    resolved.push({
      ...c,
      meaning: overrideMeaning || c.meaning,
      source: overrideMeaning ? "book-override" : "global",
      globalMeaning: c.meaning,
    });
  }

  for (const c of overrides?.customColors || []) {
    if (resolved.some((r) => r.id === c.id)) continue;
    resolved.push({
      ...c,
      isDefault: false,
      source: "book-custom",
    });
  }

  return resolved;
}

export function resolveColorHex(
  colorCode: string | null | undefined,
  palette: HighlightColorDef[]
): string {
  if (!colorCode) return DEFAULT_HIGHLIGHT_COLORS[0].hex;
  if (colorCode.startsWith("#")) return normalizeHex(colorCode);
  const found = palette.find((c) => c.id === colorCode);
  if (found) return found.hex;
  const fallback = DEFAULT_HIGHLIGHT_COLORS.find((c) => c.id === colorCode);
  return fallback?.hex || DEFAULT_HIGHLIGHT_COLORS[0].hex;
}

export function resolveColorLabel(
  colorCode: string | null | undefined,
  palette: HighlightColorDef[]
): { name: string; meaning: string; hex: string } {
  const found = palette.find((c) => c.id === (colorCode || "yellow"));
  if (found) return { name: found.name, meaning: found.meaning, hex: found.hex };
  if (colorCode?.startsWith("#")) {
    return { name: colorCode, meaning: "Custom", hex: normalizeHex(colorCode) };
  }
  const def = DEFAULT_HIGHLIGHT_COLORS[0];
  return { name: def.name, meaning: def.meaning, hex: def.hex };
}

export function resolveBookConfig(
  globalSettings: UserReaderSettings,
  bookSettings: BookReaderSettings | null | undefined
): ResolvedBookConfig {
  return {
    colors: resolveBookColors(
      globalSettings.highlightColors,
      bookSettings?.highlightColorOverrides
    ),
    showClock:
      typeof bookSettings?.showClock === "boolean"
        ? bookSettings.showClock
        : globalSettings.showClock,
    clockFormat: globalSettings.clockFormat,
    pageTurnAnimation:
      typeof bookSettings?.pageTurnAnimation === "boolean"
        ? bookSettings.pageTurnAnimation
        : globalSettings.pageTurnAnimation,
    pageTurnStyle: globalSettings.pageTurnStyle,
    volumeKeyTurn: globalSettings.volumeKeyTurn,
    volumeKeyInvert: globalSettings.volumeKeyInvert,
    defaultNoteMode:
      bookSettings?.defaultNoteMode === "handwritten" ||
      bookSettings?.defaultNoteMode === "text"
        ? bookSettings.defaultNoteMode
        : globalSettings.defaultNoteMode,
    maxRecentLocations: clampMaxRecentLocations(globalSettings.maxRecentLocations),
    aiConfig: globalSettings.aiConfig,
  };
}

export function loadCachedGlobalSettings(): UserReaderSettings {
  if (typeof window === "undefined") return DEFAULT_USER_READER_SETTINGS;
  try {
    const raw = localStorage.getItem(GLOBAL_SETTINGS_CACHE_KEY);
    if (!raw) return DEFAULT_USER_READER_SETTINGS;
    const p = JSON.parse(raw) as Partial<UserReaderSettings>;
    return {
      highlightColors: sanitizeHighlightColors(p.highlightColors),
      showClock:
        typeof p.showClock === "boolean"
          ? p.showClock
          : DEFAULT_USER_READER_SETTINGS.showClock,
      clockFormat: p.clockFormat === "24h" ? "24h" : "12h",
      pageTurnAnimation:
        typeof p.pageTurnAnimation === "boolean"
          ? p.pageTurnAnimation
          : DEFAULT_USER_READER_SETTINGS.pageTurnAnimation,
      pageTurnStyle: p.pageTurnStyle === "slide" ? "slide" : "flip",
      volumeKeyTurn:
        typeof p.volumeKeyTurn === "boolean"
          ? p.volumeKeyTurn
          : DEFAULT_USER_READER_SETTINGS.volumeKeyTurn,
      volumeKeyInvert:
        typeof p.volumeKeyInvert === "boolean"
          ? p.volumeKeyInvert
          : DEFAULT_USER_READER_SETTINGS.volumeKeyInvert,
      defaultNoteMode:
        p.defaultNoteMode === "handwritten" ? "handwritten" : "text",
      maxRecentLocations: clampMaxRecentLocations(p.maxRecentLocations),
      aiConfig: sanitizeAiConfig(p.aiConfig),
    };
  } catch {
    return DEFAULT_USER_READER_SETTINGS;
  }
}

export function cacheGlobalSettings(settings: UserReaderSettings): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(GLOBAL_SETTINGS_CACHE_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export async function fetchAndCacheGlobalSettings(): Promise<UserReaderSettings> {
  try {
    const res = await fetch("/api/settings");
    if (!res.ok) return loadCachedGlobalSettings();
    const data = await res.json();
    if (data.settings) {
      const next: UserReaderSettings = {
        highlightColors: sanitizeHighlightColors(data.settings.highlightColors),
        showClock: Boolean(data.settings.showClock),
        clockFormat: data.settings.clockFormat === "24h" ? "24h" : "12h",
        pageTurnAnimation:
          typeof data.settings.pageTurnAnimation === "boolean"
            ? data.settings.pageTurnAnimation
            : true,
        pageTurnStyle: data.settings.pageTurnStyle === "slide" ? "slide" : "flip",
        volumeKeyTurn: Boolean(data.settings.volumeKeyTurn),
        volumeKeyInvert: Boolean(data.settings.volumeKeyInvert),
        defaultNoteMode:
          data.settings.defaultNoteMode === "handwritten" ? "handwritten" : "text",
        maxRecentLocations: clampMaxRecentLocations(data.settings.maxRecentLocations),
        aiConfig: sanitizeAiConfig(data.settings.aiConfig),
      };
      cacheGlobalSettings(next);
      return next;
    }
  } catch {
    // offline fallback
  }
  return loadCachedGlobalSettings();
}

export async function saveGlobalSettings(
  settings: UserReaderSettings
): Promise<UserReaderSettings> {
  cacheGlobalSettings(settings);
  try {
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.settings) {
        cacheGlobalSettings(data.settings);
        return data.settings as UserReaderSettings;
      }
    }
  } catch {
    // offline: kept in localStorage
  }
  return settings;
}

export function loadCachedBookSettings(bookId: string): BookReaderSettings {
  if (typeof window === "undefined") return EMPTY_BOOK_READER_SETTINGS;
  try {
    const raw = localStorage.getItem(bookSettingsCacheKey(bookId));
    if (!raw) return EMPTY_BOOK_READER_SETTINGS;
    const p = JSON.parse(raw) as Partial<BookReaderSettings>;
    return {
      highlightColorOverrides: sanitizeBookColorOverrides(p.highlightColorOverrides),
      showClock: typeof p.showClock === "boolean" ? p.showClock : null,
      pageTurnAnimation:
        typeof p.pageTurnAnimation === "boolean" ? p.pageTurnAnimation : null,
      defaultNoteMode:
        p.defaultNoteMode === "handwritten" || p.defaultNoteMode === "text"
          ? p.defaultNoteMode
          : null,
    };
  } catch {
    return EMPTY_BOOK_READER_SETTINGS;
  }
}

export function cacheBookSettings(
  bookId: string,
  settings: BookReaderSettings
): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(bookSettingsCacheKey(bookId), JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export async function saveBookSettings(
  bookId: string,
  settings: BookReaderSettings
): Promise<BookReaderSettings> {
  cacheBookSettings(bookId, settings);
  try {
    const res = await fetch(`/api/books/${bookId}/settings`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.settings) {
        cacheBookSettings(bookId, data.settings);
        return data.settings as BookReaderSettings;
      }
    }
  } catch {
    // offline: kept in localStorage
  }
  return settings;
}
