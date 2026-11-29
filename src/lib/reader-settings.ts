export type AutoSaveLanguageScope = "all" | "ar" | "en";

export interface AppSettings {
  autoSaveVocab: boolean;
  autoSaveLanguages: AutoSaveLanguageScope;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  autoSaveVocab: true,
  autoSaveLanguages: "all",
};

export const APP_SETTINGS_KEY = "maktaba-app-settings";

export function loadAppSettings(): AppSettings {
  if (typeof window === "undefined") return DEFAULT_APP_SETTINGS;
  try {
    const raw = localStorage.getItem(APP_SETTINGS_KEY);
    if (!raw) return DEFAULT_APP_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      autoSaveVocab:
        typeof parsed.autoSaveVocab === "boolean"
          ? parsed.autoSaveVocab
          : DEFAULT_APP_SETTINGS.autoSaveVocab,
      autoSaveLanguages:
        parsed.autoSaveLanguages === "ar" ||
        parsed.autoSaveLanguages === "en" ||
        parsed.autoSaveLanguages === "all"
          ? parsed.autoSaveLanguages
          : DEFAULT_APP_SETTINGS.autoSaveLanguages,
    };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export function saveAppSettings(settings: AppSettings): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(APP_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export interface TypographyPrefs {
  fontSize: number;
  lineHeight: number;
  wordSpacing: number;
  letterSpacing: number;
  margin: number;
  googleFont: string;
}

export const DEFAULT_TYPOGRAPHY: TypographyPrefs = {
  fontSize: 110,
  lineHeight: 1.7,
  wordSpacing: 0,
  letterSpacing: 0,
  margin: 12,
  googleFont: "Amiri",
};
