"use client";

import { useEffect, useState } from "react";
import {
  BookA,
  Check,
  Clock,
  Globe,
  Highlighter,
  Monitor,
  Palette,
  PenTool,
  Plus,
  Smartphone,
  Sparkles,
  Tablet,
  Volume2,
} from "lucide-react";
import { DeleteSwallowButton } from "@/components/ui/delete-swallow-button";
import { toast } from "sonner";
import { AppHeader } from "@/components/app-header";
import { DictionaryManagerDialog } from "@/components/dictionary-manager-dialog";
import { AiSettingsSection } from "@/components/settings/ai-settings-section";
import { PwaDiagnosticsSection } from "@/components/settings/pwa-diagnostics-section";
import { APP_THEMES, useAppTheme } from "@/components/theme-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useI18n } from "@/lib/i18n";
import {
  formatRelativeTime,
  getOrCreateDeviceIdentity,
  registerDeviceWithServer,
  type DeviceIdentity,
} from "@/lib/device-identity";
import {
  DEFAULT_APP_SETTINGS,
  loadAppSettings,
  saveAppSettings,
  type AppSettings,
  type AutoSaveLanguageScope,
} from "@/lib/reader-settings";
import {
  DEFAULT_USER_READER_SETTINGS,
  fetchAndCacheGlobalSettings,
  loadCachedGlobalSettings,
  normalizeHex,
  saveGlobalSettings,
  type HighlightColorDef,
  type UserReaderSettings,
} from "@/lib/reader-config";
import { getDictionaryCount } from "@/lib/dictionary-db";

interface SyncedDeviceItem {
  id: string;
  name: string;
  platform: string;
  lastSeenAt: string;
  latestProgress: {
    bookId: string;
    bookTitle: string;
    bookAuthor: string | null;
    currentCfi: string;
    progressPercentage: number;
    updatedAt: string;
  } | null;
}

export default function SettingsPage() {
  const { lang, setLang, t } = useI18n();
  const { theme, setTheme } = useAppTheme();
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [readerSettings, setReaderSettings] = useState<UserReaderSettings>(
    DEFAULT_USER_READER_SETTINGS
  );
  const [newColorName, setNewColorName] = useState("");
  const [newColorHex, setNewColorHex] = useState("#A855F7");
  const [newColorMeaning, setNewColorMeaning] = useState("");
  const [dictCount, setDictCount] = useState(0);
  const [device, setDevice] = useState<DeviceIdentity | null>(null);
  const [deviceNameInput, setDeviceNameInput] = useState("");
  const [savingDevice, setSavingDevice] = useState(false);
  const [syncedDevices, setSyncedDevices] = useState<SyncedDeviceItem[]>([]);

  async function loadDevices() {
    try {
      const res = await fetch("/api/devices");
      if (res.ok) {
        const data = await res.json();
        setSyncedDevices((data.devices || []) as SyncedDeviceItem[]);
      }
    } catch {
      // ignore offline
    }
  }

  useEffect(() => {
    setSettings(loadAppSettings());
    setReaderSettings(loadCachedGlobalSettings());
    fetchAndCacheGlobalSettings().then(setReaderSettings).catch(() => {});
    getDictionaryCount().then(setDictCount).catch(() => {});
    const identity = getOrCreateDeviceIdentity();
    setDevice(identity);
    setDeviceNameInput(identity.deviceName);
    registerDeviceWithServer()
      .then(() => loadDevices())
      .catch(() => {});
  }, []);

  async function handleSaveDeviceName() {
    const trimmed = deviceNameInput.trim();
    if (!trimmed) {
      toast.error("Please enter a device name");
      return;
    }
    setSavingDevice(true);
    try {
      const updated = await registerDeviceWithServer(trimmed);
      setDevice(updated);
      setDeviceNameInput(updated.deviceName);
      await loadDevices();
      toast.success(`Device renamed to "${updated.deviceName}"`);
    } catch {
      toast.error("Failed to save device name");
    } finally {
      setSavingDevice(false);
    }
  }

  async function handleRemoveDevice(targetId: string, targetName: string) {
    try {
      const res = await fetch(
        `/api/devices?deviceId=${encodeURIComponent(targetId)}`,
        { method: "DELETE" }
      );
      if (!res.ok) throw new Error();
      setSyncedDevices((prev) => prev.filter((d) => d.id !== targetId));
      toast.success(`Removed "${targetName}"`);
    } catch {
      toast.error("Failed to remove device");
    }
  }

  function updateSettings(patch: Partial<AppSettings>) {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveAppSettings(next);
    toast.success("Settings saved");
  }

  function updateReaderSettings(patch: Partial<UserReaderSettings>) {
    const next = { ...readerSettings, ...patch };
    setReaderSettings(next);
    void saveGlobalSettings(next);
  }

  function handleUpdateColorMeaning(id: string, meaning: string) {
    const nextColors = readerSettings.highlightColors.map((c) =>
      c.id === id ? { ...c, meaning } : c
    );
    updateReaderSettings({ highlightColors: nextColors });
  }

  function handleAddGlobalColor() {
    const name = newColorName.trim();
    const meaning = newColorMeaning.trim();
    if (!name || !meaning) {
      toast.error("Please enter both a color name and meaning");
      return;
    }
    const custom: HighlightColorDef = {
      id: `custom-${Date.now().toString(36)}`,
      name,
      hex: normalizeHex(newColorHex, "#A855F7"),
      meaning,
      isDefault: false,
    };
    updateReaderSettings({
      highlightColors: [...readerSettings.highlightColors, custom],
    });
    setNewColorName("");
    setNewColorMeaning("");
    setNewColorHex("#A855F7");
    toast.success(`Added "${name}" globally`);
  }

  function handleRemoveGlobalColor(id: string) {
    updateReaderSettings({
      highlightColors: readerSettings.highlightColors.filter((c) => c.id !== id),
    });
    toast.success("Custom color removed");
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

        {/* This Device & Synced Devices */}
        <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-xs">
          <div>
            <div className="flex items-center gap-2 font-semibold">
              <Smartphone className="h-4 w-4 text-primary" />
              <h2>This Device &amp; Synced Devices</h2>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Name this device so Whispersync and Continue Reading show where you last read.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={deviceNameInput}
              onChange={(e) => setDeviceNameInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSaveDeviceName();
              }}
              placeholder="e.g., Maro's iPhone, Work Laptop"
              maxLength={100}
              className="flex-1"
            />
            <Button
              size="sm"
              onClick={handleSaveDeviceName}
              disabled={savingDevice || !deviceNameInput.trim()}
              className="shrink-0"
            >
              {savingDevice ? "Saving..." : "Save Name"}
            </Button>
          </div>

          {syncedDevices.length > 0 && (
            <>
              <Separator />
              <div className="space-y-2">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Synced Devices ({syncedDevices.length})
                </p>
                <div className="space-y-2">
                  {syncedDevices.map((item) => {
                    const isCurrent = device?.deviceId === item.id;
                    return (
                      <div
                        key={item.id}
                        data-swallow-target
                        className="flex items-center justify-between gap-3 rounded-xl border bg-background/60 px-3 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          {item.platform === "tablet" ? (
                            <Tablet className="h-4 w-4 shrink-0 text-primary" />
                          ) : item.platform === "desktop" ? (
                            <Monitor className="h-4 w-4 shrink-0 text-primary" />
                          ) : (
                            <Smartphone className="h-4 w-4 shrink-0 text-primary" />
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-medium">
                                {item.name}
                              </span>
                              {isCurrent && (
                                <Badge variant="secondary" className="text-[10px]">
                                  This device
                                </Badge>
                              )}
                            </div>
                            <p className="truncate text-xs text-muted-foreground">
                              {item.latestProgress ? (
                                <>
                                  {item.latestProgress.bookTitle} •{" "}
                                  {Math.round(item.latestProgress.progressPercentage)}% •{" "}
                                  {formatRelativeTime(item.latestProgress.updatedAt)}
                                </>
                              ) : (
                                <>Active {formatRelativeTime(item.lastSeenAt)}</>
                              )}
                            </p>
                          </div>
                        </div>

                        {!isCurrent && (
                          <DeleteSwallowButton
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                            iconClassName="h-3.5 w-3.5"
                            onDelete={() => handleRemoveDevice(item.id, item.name)}
                            aria-label={`Remove ${item.name}`}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </section>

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

        {/* Reading Experience (Clock, Controls, Animations, Notes) */}
        <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 font-semibold">
                <Clock className="h-4 w-4 text-primary" />
                <h2>Visible Reading Clock</h2>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Show a subtle live clock while reading (can also be overridden per book).
              </p>
            </div>
            <Switch
              checked={readerSettings.showClock}
              onCheckedChange={(checked) => {
                updateReaderSettings({ showClock: checked });
                toast.success(checked ? "Reading clock enabled" : "Reading clock hidden");
              }}
            />
          </div>

          {readerSettings.showClock && (
            <div className="flex items-center justify-between gap-3 rounded-xl border bg-background/60 px-3 py-2">
              <span className="text-xs font-medium">Clock Format</span>
              <Tabs
                value={readerSettings.clockFormat}
                onValueChange={(v) =>
                  updateReaderSettings({ clockFormat: v as "12h" | "24h" })
                }
              >
                <TabsList>
                  <TabsTrigger value="12h">12-hour</TabsTrigger>
                  <TabsTrigger value="24h">24-hour</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          )}

          <Separator />

          {/* Page Turn Animation */}
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 font-semibold">
                <Sparkles className="h-4 w-4 text-primary" />
                <h2>Page Turn Animation</h2>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Enable or disable animated page turns globally (overridable per book).
              </p>
            </div>
            <Switch
              checked={readerSettings.pageTurnAnimation}
              onCheckedChange={(checked) => {
                updateReaderSettings({ pageTurnAnimation: checked });
                toast.success(
                  checked ? "Page turn animation enabled" : "Page turn animation disabled"
                );
              }}
            />
          </div>

          {readerSettings.pageTurnAnimation && (
            <div className="flex items-center justify-between gap-3 rounded-xl border bg-background/60 px-3 py-2">
              <span className="text-xs font-medium">Animation Style</span>
              <Tabs
                value={readerSettings.pageTurnStyle}
                onValueChange={(v) =>
                  updateReaderSettings({ pageTurnStyle: v as "flip" | "slide" })
                }
              >
                <TabsList>
                  <TabsTrigger value="flip">Book Flip (3D)</TabsTrigger>
                  <TabsTrigger value="slide">Slide</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          )}

          <Separator />

          {/* Turn Pages with Volume Controls */}
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 font-semibold">
                <Volume2 className="h-4 w-4 text-primary" />
                <h2>Turn Pages with Volume Controls</h2>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Use Volume Up/Down or PageUp/PageDown keys to turn pages (works with Bluetooth page-turners, desktop keys, and supported Android browsers).
              </p>
            </div>
            <Switch
              checked={readerSettings.volumeKeyTurn}
              onCheckedChange={(checked) => {
                updateReaderSettings({ volumeKeyTurn: checked });
                toast.success(
                  checked ? "Volume-key page turning enabled" : "Volume-key page turning disabled"
                );
              }}
            />
          </div>

          {readerSettings.volumeKeyTurn && (
            <div className="flex items-center justify-between gap-3 rounded-xl border bg-background/60 px-3 py-2">
              <span className="text-xs font-medium">
                Invert Volume Direction (Up = Next, Down = Previous)
              </span>
              <Switch
                checked={readerSettings.volumeKeyInvert}
                onCheckedChange={(checked) =>
                  updateReaderSettings({ volumeKeyInvert: checked })
                }
              />
            </div>
          )}

          <Separator />

          {/* Default Note Mode (Text vs Handwritten) */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 font-semibold">
                <PenTool className="h-4 w-4 text-primary" />
                <h2>Default Note Mode</h2>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Choose whether notes open as Text or Handwritten by default (you can always switch tabs or override per book).
              </p>
            </div>
            <Tabs
              value={readerSettings.defaultNoteMode}
              onValueChange={(v) => {
                updateReaderSettings({ defaultNoteMode: v as "text" | "handwritten" });
                toast.success(
                  v === "handwritten"
                    ? "Default note mode set to Handwritten"
                    : "Default note mode set to Text"
                );
              }}
            >
              <TabsList>
                <TabsTrigger value="text">Text Note</TabsTrigger>
                <TabsTrigger value="handwritten">Handwritten</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <Separator />

          {/* Max Recent Locations (Reading Timeline) */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 font-semibold">
                <Clock className="h-4 w-4 text-primary" />
                <h2>Max Recent Locations</h2>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Maximum number of recent jump dots kept in the Reading Timeline (1–20, default 5).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 w-8 p-0"
                disabled={readerSettings.maxRecentLocations <= 1}
                onClick={() => {
                  const next = Math.max(1, readerSettings.maxRecentLocations - 1);
                  updateReaderSettings({ maxRecentLocations: next });
                }}
              >
                -
              </Button>
              <span className="w-8 text-center text-sm font-semibold tabular-nums">
                {readerSettings.maxRecentLocations}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 w-8 p-0"
                disabled={readerSettings.maxRecentLocations >= 20}
                onClick={() => {
                  const next = Math.min(20, readerSettings.maxRecentLocations + 1);
                  updateReaderSettings({ maxRecentLocations: next });
                }}
              >
                +
              </Button>
            </div>
          </div>
        </section>

        {/* AI Assistant & Voice Dictation (BYOK) */}
        <AiSettingsSection
          aiConfig={readerSettings.aiConfig}
          onChange={(nextAi) => updateReaderSettings({ aiConfig: nextAi })}
        />

        {/* Highlight Colors & Global Meanings */}
        <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-xs">
          <div>
            <div className="flex items-center gap-2 font-semibold">
              <Highlighter className="h-4 w-4 text-primary" />
              <h2>Highlight Colors &amp; Global Meanings</h2>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Assign a global meaning to each highlight color (overridable per book inside the reader) or add custom hex colors.
            </p>
          </div>

          <div className="space-y-2.5">
            {readerSettings.highlightColors.map((color) => (
              <div
                key={color.id}
                data-swallow-target
                className="flex flex-col gap-2 rounded-xl border bg-background/60 p-3 sm:flex-row sm:items-center"
              >
                <div className="flex items-center gap-2.5 sm:w-40">
                  <span
                    className="h-6 w-6 shrink-0 rounded-full border border-black/15"
                    style={{ backgroundColor: color.hex }}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{color.name}</div>
                    <code className="text-[10px] text-muted-foreground">{color.hex}</code>
                  </div>
                </div>
                <Input
                  value={color.meaning}
                  onChange={(e) => handleUpdateColorMeaning(color.id, e.target.value)}
                  placeholder="Color meaning..."
                  dir="auto"
                  className="flex-1 text-xs"
                />
                {!color.isDefault && (
                  <DeleteSwallowButton
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                    iconClassName="h-3.5 w-3.5"
                    onDelete={() => handleRemoveGlobalColor(color.id)}
                    aria-label={`Remove ${color.name}`}
                  />
                )}
              </div>
            ))}
          </div>

          <Separator />

          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Add Global Custom Color
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={normalizeHex(newColorHex, "#A855F7")}
                  onChange={(e) => setNewColorHex(e.target.value.toUpperCase())}
                  className="h-9 w-11 cursor-pointer rounded-lg border bg-transparent p-0.5"
                />
                <Input
                  value={newColorHex}
                  onChange={(e) => setNewColorHex(e.target.value)}
                  placeholder="#A855F7"
                  className="w-24 font-mono text-xs"
                  maxLength={7}
                />
              </div>
              <Input
                value={newColorName}
                onChange={(e) => setNewColorName(e.target.value)}
                placeholder="Name (e.g. Purple)"
                className="sm:w-36 text-xs"
                dir="auto"
              />
              <Input
                value={newColorMeaning}
                onChange={(e) => setNewColorMeaning(e.target.value)}
                placeholder="Meaning..."
                className="flex-1 text-xs"
                dir="auto"
              />
              <Button size="sm" onClick={handleAddGlobalColor} className="shrink-0">
                <Plus className="h-4 w-4" />
                Add
              </Button>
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

        {/* PWA & Install Status */}
        <PwaDiagnosticsSection />
      </main>
    </div>
  );
}
