"use client";

import { useEffect, useState } from "react";
import { BookA, Check, Globe, Palette, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { AppHeader } from "@/components/app-header";
import { DictionaryManagerDialog } from "@/components/dictionary-manager-dialog";
import { APP_THEMES, useAppTheme } from "@/components/theme-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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

      <main className="mx-auto max-w-3xl space-y-5 px-4 py-6 md:ps-64">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t("settings")}</h1>
          <p className="text-sm text-muted-foreground">
            Customize language, appearance, auto-saved vocabulary rules, and offline dictionaries.
          </p>
        </div>

        {/* Interface Language & App Theme */}
        <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-semibold">
              <Globe className="h-4 w-4 text-primary" />
              <h2>{t("interfaceLanguage")}</h2>
            </div>
            <Tabs value={lang} onValueChange={(v) => setLang(v as "en" | "ar")}>
              <TabsList>
                <TabsTrigger value="en">English (LTR)</TabsTrigger>
                <TabsTrigger value="ar">العربية (RTL)</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <Separator />

          <div className="space-y-3">
            <div className="flex items-center gap-2 font-semibold">
              <Palette className="h-4 w-4 text-primary" />
              <h2>{t("appTheme")}</h2>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {APP_THEMES.map((item) => {
                const active = theme === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTheme(item.id)}
                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-start text-xs font-medium transition-all ${
                      active ? "ring-2 ring-primary" : "hover:opacity-90"
                    }`}
                    style={{
                      backgroundColor: item.bg,
                      color: item.fg,
                    }}
                  >
                    <span className="truncate">{item.label}</span>
                    <span className="flex shrink-0 items-center gap-1">
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-white/20"
                        style={{ backgroundColor: item.accent }}
                      />
                      {active && <Check className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Auto-Save Vocabulary Controls */}
        <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-xs">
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
            <Switch
              checked={settings.autoSaveVocab}
              onCheckedChange={(checked) => updateSettings({ autoSaveVocab: checked })}
            />
          </div>

          {settings.autoSaveVocab && (
            <>
              <Separator />
              <div className="space-y-2">
                <label className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {t("autoSaveLangs")}
                </label>
                <Tabs
                  value={settings.autoSaveLanguages}
                  onValueChange={(v) =>
                    updateSettings({ autoSaveLanguages: v as AutoSaveLanguageScope })
                  }
                  className="w-full"
                >
                  <TabsList className="grid w-full grid-cols-3">
                    <TabsTrigger value="all">{t("allLanguages")}</TabsTrigger>
                    <TabsTrigger value="ar">{t("arabicOnly")}</TabsTrigger>
                    <TabsTrigger value="en">{t("englishOnly")}</TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>
            </>
          )}
        </section>

        {/* Dictionary Storage & Manager */}
        <section className="space-y-3 rounded-2xl border bg-card p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold">
              <BookA className="h-4 w-4 text-primary" />
              <h2>{t("dictStorage")}</h2>
            </div>
            <Badge variant="secondary">{dictCount} cached words</Badge>
          </div>
          <div className="space-y-1 text-xs text-muted-foreground">
            <p>
              <strong>Server / Disk Folder:</strong> <code>data/dictionaries/</code> (Docker:{" "}
              <code>/data/dictionaries</code>)
            </p>
            <p>
              <strong>Browser Offline Cache:</strong> IndexedDB <code>maktaba-dict-db</code>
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
