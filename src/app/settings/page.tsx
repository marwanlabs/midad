"use client";

import { useEffect, useState } from "react";
import { BookA, Globe, Moon, Sparkles, Sun } from "lucide-react";
import { toast } from "sonner";
import { AppHeader } from "@/components/app-header";
import { DictionaryManagerDialog } from "@/components/dictionary-manager-dialog";
import { useAppTheme } from "@/components/theme-provider";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import {
  DEFAULT_APP_SETTINGS,
  loadAppSettings,
  saveAppSettings,
  type AppSettings,
  type AutoSaveLanguageScope,
} from "@/lib/reader-settings";
import { getDictionaryCount } from "@/lib/dictionary-db";

export default function SettingsPage() {
  const { lang, setLang, t } = useI18n();
  const { theme, setTheme } = useAppTheme();
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [dictCount, setDictCount] = useState(0);

  useEffect(() => {
    setSettings(loadAppSettings());
    getDictionaryCount().then(setDictCount).catch(() => {});
  }, []);

  function updateSettings(patch: Partial<AppSettings>) {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveAppSettings(next);
    toast.success("Settings saved");
  }

  return (
    <div className="min-h-dvh pb-20 md:pb-8">
      <AppHeader />

      <main className="mx-auto max-w-2xl space-y-5 px-4 py-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t("settings")}</h1>
          <p className="text-sm text-muted-foreground">
            Customize language, appearance, auto-saved vocabulary rules, and offline dictionaries.
          </p>
        </div>

        {/* Interface Language */}
        <section className="rounded-2xl border bg-card p-5">
          <div className="mb-3 flex items-center gap-2 font-semibold">
            <Globe className="h-4 w-4 text-primary" />
            <h2>{t("interfaceLanguage")}</h2>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant={lang === "en" ? "default" : "outline"}
              onClick={() => setLang("en")}
            >
              English (LTR)
            </Button>
            <Button
              variant={lang === "ar" ? "default" : "outline"}
              onClick={() => setLang("ar")}
            >
              العربية (RTL)
            </Button>
          </div>
        </section>

        {/* App Theme */}
        <section className="rounded-2xl border bg-card p-5">
          <div className="mb-3 flex items-center gap-2 font-semibold">
            {theme === "dark" ? (
              <Moon className="h-4 w-4 text-primary" />
            ) : (
              <Sun className="h-4 w-4 text-primary" />
            )}
            <h2>{t("appTheme")}</h2>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant={theme === "light" ? "default" : "outline"}
              onClick={() => setTheme("light")}
            >
              <Sun className="h-4 w-4" />
              Light
            </Button>
            <Button
              variant={theme === "dark" ? "default" : "outline"}
              onClick={() => setTheme("dark")}
            >
              <Moon className="h-4 w-4" />
              Dark
            </Button>
          </div>
        </section>

        {/* Auto-Save Vocabulary Controls */}
        <section className="space-y-4 rounded-2xl border bg-card p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 font-semibold">
                <Sparkles className="h-4 w-4 text-primary" />
                <h2>{t("autoSaveVocab")}</h2>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Automatically add words to Vocabulary Builder when you select them in the reader.
              </p>
            </div>
            <Button
              size="sm"
              variant={settings.autoSaveVocab ? "default" : "outline"}
              onClick={() =>
                updateSettings({ autoSaveVocab: !settings.autoSaveVocab })
              }
            >
              {settings.autoSaveVocab ? "Enabled" : "Disabled"}
            </Button>
          </div>

          {settings.autoSaveVocab && (
            <div>
              <label className="mb-2 block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {t("autoSaveLangs")}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "all", label: t("allLanguages") },
                    { id: "ar", label: t("arabicOnly") },
                    { id: "en", label: t("englishOnly") },
                  ] as Array<{ id: AutoSaveLanguageScope; label: string }>
                ).map((opt) => (
                  <Button
                    key={opt.id}
                    size="sm"
                    variant={
                      settings.autoSaveLanguages === opt.id ? "default" : "outline"
                    }
                    onClick={() =>
                      updateSettings({ autoSaveLanguages: opt.id })
                    }
                  >
                    {opt.label}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Dictionary Storage & Manager */}
        <section className="space-y-3 rounded-2xl border bg-card p-5">
          <div className="flex items-center gap-2 font-semibold">
            <BookA className="h-4 w-4 text-primary" />
            <h2>{t("dictStorage")}</h2>
          </div>
          <div className="space-y-1 text-xs text-muted-foreground">
            <p>
              <strong>Server / Disk Folder:</strong> <code>data/dictionaries/</code> (mounted to{" "}
              <code>/data/dictionaries</code> in Docker)
            </p>
            <p>
              <strong>Browser Offline Cache (IndexedDB):</strong> <code>maktaba-dict-db</code> (
              <strong>{dictCount}</strong> cached words)
            </p>
            <p>
              Every word you look up online is automatically cached in IndexedDB for offline reading, and you can upload multiple StarDict / JSON / TSV dictionaries per language.
            </p>
          </div>
          <DictionaryManagerDialog
            trigger={
              <Button variant="outline" size="sm">
                <BookA className="h-4 w-4" />
                Manage &amp; Upload Dictionaries
              </Button>
            }
          />
        </section>
      </main>
    </div>
  );
}
