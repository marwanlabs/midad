"use client";

import { createContext, useContext, useEffect, useState } from "react";

export type AppTheme =
  | "light"
  | "dark"
  | "oled"
  | "sepia"
  | "dracula"
  | "catppuccin-mocha"
  | "catppuccin-latte"
  | "nord"
  | "gruvbox"
  | "solarized-dark"
  | "rose-pine";

export interface AppThemeMeta {
  id: AppTheme;
  label: string;
  isDark: boolean;
  bg: string;
  fg: string;
  accent: string;
}

export const APP_THEMES: AppThemeMeta[] = [
  { id: "light", label: "Light", isDark: false, bg: "#ffffff", fg: "#0f172a", accent: "#2563eb" },
  { id: "dark", label: "Dark", isDark: true, bg: "#0f1115", fg: "#f1f5f9", accent: "#60a5fa" },
  { id: "oled", label: "OLED Black", isDark: true, bg: "#000000", fg: "#e5e5e5", accent: "#60a5fa" },
  { id: "sepia", label: "Sepia", isDark: false, bg: "#f4ecd8", fg: "#3b2f2f", accent: "#8b5a2b" },
  { id: "dracula", label: "Dracula", isDark: true, bg: "#282a36", fg: "#f8f8f2", accent: "#bd93f9" },
  { id: "catppuccin-mocha", label: "Catppuccin Mocha", isDark: true, bg: "#1e1e2e", fg: "#cdd6f4", accent: "#cba6f7" },
  { id: "catppuccin-latte", label: "Catppuccin Latte", isDark: false, bg: "#eff1f5", fg: "#4c4f69", accent: "#8839ef" },
  { id: "nord", label: "Nord", isDark: true, bg: "#2e3440", fg: "#eceff4", accent: "#88c0d0" },
  { id: "gruvbox", label: "Gruvbox", isDark: true, bg: "#282828", fg: "#ebdbb2", accent: "#fabd2f" },
  { id: "solarized-dark", label: "Solarized Dark", isDark: true, bg: "#002b36", fg: "#eee8d5", accent: "#2aa198" },
  { id: "rose-pine", label: "Rosé Pine", isDark: true, bg: "#191724", fg: "#e0def4", accent: "#ebbcba" },
];

const DARK_THEMES = new Set<string>(
  APP_THEMES.filter((t) => t.isDark).map((t) => t.id)
);

interface ThemeContextValue {
  theme: AppTheme;
  isDark: boolean;
  toggleTheme: () => void;
  setTheme: (theme: AppTheme) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  isDark: false,
  toggleTheme: () => {},
  setTheme: () => {},
});

const STORAGE_KEY = "maktaba-app-theme";

function applyDomTheme(t: AppTheme) {
  document.documentElement.setAttribute("data-theme", t);
  document.documentElement.classList.toggle("dark", DARK_THEMES.has(t));
  const meta = APP_THEMES.find((item) => item.id === t);
  if (meta) {
    let tag = document.querySelector('meta[name="theme-color"]:not([media])') as HTMLMetaElement | null;
    if (!tag) {
      tag = document.createElement("meta");
      tag.name = "theme-color";
      document.head.appendChild(tag);
    }
    tag.content = meta.bg;
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<AppTheme>("oled");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as AppTheme | null;
      if (saved && APP_THEMES.some((t) => t.id === saved)) {
        setThemeState(saved);
        applyDomTheme(saved);
      } else {
        setThemeState("oled");
        applyDomTheme("oled");
      }
    } catch {
      // ignore
    }
  }, []);

  function setTheme(next: AppTheme) {
    setThemeState(next);
    applyDomTheme(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }

  function toggleTheme() {
    setTheme(DARK_THEMES.has(theme) ? "light" : "dark");
  }

  return (
    <ThemeContext.Provider
      value={{ theme, isDark: DARK_THEMES.has(theme), toggleTheme, setTheme }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useAppTheme() {
  return useContext(ThemeContext);
}
