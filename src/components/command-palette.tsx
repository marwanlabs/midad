"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  BookMarked,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Globe,
  Highlighter,
  Keyboard,
  Library,
  List,
  Minus,
  Plus,
  RotateCcw,
  ScrollText,
  Search,
  Settings,
  Type,
} from "lucide-react";
import { toast } from "sonner";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { APP_THEMES, useAppTheme } from "@/components/theme-provider";
import { usePwa } from "@/components/pwa-register";
import { useI18n } from "@/lib/i18n";
import { syncDictionariesToIndexedDB } from "@/lib/dictionary-db";
import { getCachedBooksList } from "@/lib/offline-store";

interface QuickBook {
  id: string;
  title: string;
  author: string | null;
}

export function openCommandPalette() {
  window.dispatchEvent(new Event("maktaba-open-cmdk"));
}

function dispatchReaderCmd(cmd: string, value?: string) {
  window.dispatchEvent(
    new CustomEvent("maktaba-reader-cmd", { detail: { cmd, value } })
  );
}

export function CommandPalette() {
  const router = useRouter();
  const pathname = usePathname();
  const { setTheme } = useAppTheme();
  const { setLang } = useI18n();
  const { canInstall, installPwa } = usePwa();

  const [open, setOpen] = useState(false);
  const [books, setBooks] = useState<QuickBook[]>([]);

  const isReading = pathname.startsWith("/read/");

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    }
    function onOpenEvent() {
      setOpen(true);
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("maktaba-open-cmdk", onOpenEvent);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("maktaba-open-cmdk", onOpenEvent);
    };
  }, []);

  // Load books list when palette opens
  useEffect(() => {
    if (!open) return;
    fetch("/api/books")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.books) setBooks(data.books);
      })
      .catch(async () => {
        const cached = await getCachedBooksList();
        setBooks(cached);
      });
  }, [open]);

  function run(fn: () => void) {
    setOpen(false);
    fn();
  }

  function triggerExport(format: "json" | "markdown" | "csv") {
    const a = document.createElement("a");
    a.href = `/api/export?format=${format}&scope=all`;
    a.download = "";
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast.success(`Downloading ${format.toUpperCase()} export...`);
  }

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder="Type a command, book title, or theme..." />
      <CommandList>
        <CommandEmpty>No matching commands or books.</CommandEmpty>

        {/* Contextual Reader Actions */}
        {isReading && (
          <>
            <CommandGroup heading="Reader Controls">
              <CommandItem onSelect={() => run(() => dispatchReaderCmd("toc"))}>
                <List className="h-4 w-4" />
                <span>Open Table of Contents / Outline</span>
              </CommandItem>
              <CommandItem onSelect={() => run(() => dispatchReaderCmd("highlights"))}>
                <Highlighter className="h-4 w-4" />
                <span>Open Highlights &amp; Notes</span>
              </CommandItem>
              <CommandItem onSelect={() => run(() => dispatchReaderCmd("search"))}>
                <Search className="h-4 w-4" />
                <span>Search Inside Current Book</span>
              </CommandItem>
              <CommandItem onSelect={() => run(() => dispatchReaderCmd("typography"))}>
                <Type className="h-4 w-4" />
                <span>Appearance, Fonts &amp; Spacing</span>
              </CommandItem>
              <CommandItem onSelect={() => run(() => dispatchReaderCmd("font-inc"))}>
                <Plus className="h-4 w-4" />
                <span>Increase Font Size</span>
              </CommandItem>
              <CommandItem onSelect={() => run(() => dispatchReaderCmd("font-dec"))}>
                <Minus className="h-4 w-4" />
                <span>Decrease Font Size</span>
              </CommandItem>
              <CommandItem onSelect={() => run(() => dispatchReaderCmd("font-reset"))}>
                <RotateCcw className="h-4 w-4" />
                <span>Reset Typography to Default</span>
              </CommandItem>
              <CommandItem onSelect={() => run(() => dispatchReaderCmd("flow-paginated"))}>
                <BookOpen className="h-4 w-4" />
                <span>Reading Mode: Paginated (Swipe / Wheel)</span>
              </CommandItem>
              <CommandItem onSelect={() => run(() => dispatchReaderCmd("flow-scrolled"))}>
                <ScrollText className="h-4 w-4" />
                <span>Reading Mode: Scrolled (Continuous Scrollbar)</span>
              </CommandItem>
              <CommandItem onSelect={() => run(() => dispatchReaderCmd("next"))}>
                <ChevronRight className="h-4 w-4" />
                <span>Next Page</span>
              </CommandItem>
              <CommandItem onSelect={() => run(() => dispatchReaderCmd("prev"))}>
                <ChevronLeft className="h-4 w-4" />
                <span>Previous Page</span>
              </CommandItem>
            </CommandGroup>
            <CommandSeparator />
          </>
        )}

        {/* Navigation */}
        <CommandGroup heading="Navigation">
          <CommandItem onSelect={() => run(() => router.push("/"))}>
            <Library className="h-4 w-4" />
            <span>Go to Library</span>
            <CommandShortcut>/</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => run(() => router.push("/vocabulary"))}>
            <BookMarked className="h-4 w-4" />
            <span>Go to Vocabulary Builder</span>
            <CommandShortcut>/vocabulary</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => run(() => router.push("/settings"))}>
            <Settings className="h-4 w-4" />
            <span>Go to Settings</span>
            <CommandShortcut>Alt+3</CommandShortcut>
          </CommandItem>
          <CommandItem
            onSelect={() =>
              run(() => window.dispatchEvent(new Event("maktaba-open-shortcuts")))
            }
          >
            <Keyboard className="h-4 w-4" />
            <span>View Keyboard Shortcuts</span>
            <CommandShortcut>?</CommandShortcut>
          </CommandItem>
        </CommandGroup>

        {/* Quick Open Book */}
        {books.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Open Book">
              {books.slice(0, 12).map((b) => (
                <CommandItem
                  key={b.id}
                  value={`book ${b.title} ${b.author || ""}`}
                  onSelect={() => run(() => router.push(`/read/${b.id}`))}
                >
                  <BookOpen className="h-4 w-4 shrink-0" />
                  <span className="truncate" dir="auto">
                    {b.title}
                  </span>
                  {b.author && (
                    <span className="ms-auto truncate text-xs text-muted-foreground" dir="auto">
                      {b.author}
                    </span>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}

        <CommandSeparator />

        {/* Themes */}
        <CommandGroup heading="Switch Theme">
          {APP_THEMES.map((item) => (
            <CommandItem
              key={item.id}
              value={`theme ${item.label} ${item.id}`}
              onSelect={() =>
                run(() => {
                  setTheme(item.id);
                  if (isReading) dispatchReaderCmd("theme", item.id);
                  toast.success(`Theme switched to ${item.label}`);
                })
              }
            >
              <span
                className="h-3.5 w-3.5 shrink-0 rounded-full border border-border"
                style={{ backgroundColor: item.bg }}
              />
              <span>Theme: {item.label}</span>
              <span
                className="ms-auto h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: item.accent }}
              />
            </CommandItem>
          ))}
        </CommandGroup>

        <CommandSeparator />

        {/* Interface Language */}
        <CommandGroup heading="Interface Language">
          <CommandItem onSelect={() => run(() => setLang("en"))}>
            <Globe className="h-4 w-4" />
            <span>Switch Interface to English (LTR)</span>
          </CommandItem>
          <CommandItem onSelect={() => run(() => setLang("ar"))}>
            <Globe className="h-4 w-4" />
            <span>تبديل الواجهة إلى العربية (RTL)</span>
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />

        {/* Data, Dictionaries & PWA */}
        <CommandGroup heading="Backup, Dictionaries & App">
          <CommandItem onSelect={() => run(() => triggerExport("json"))}>
            <FileJson className="h-4 w-4" />
            <span>Export Full Backup (JSON)</span>
          </CommandItem>
          <CommandItem onSelect={() => run(() => triggerExport("markdown"))}>
            <FileText className="h-4 w-4" />
            <span>Export Highlights &amp; Vocab (Markdown)</span>
          </CommandItem>
          <CommandItem onSelect={() => run(() => triggerExport("csv"))}>
            <FileSpreadsheet className="h-4 w-4" />
            <span>Export Highlights &amp; Vocab (CSV / Anki)</span>
          </CommandItem>
          <CommandItem
            onSelect={() =>
              run(async () => {
                try {
                  const res = await syncDictionariesToIndexedDB(true);
                  toast.success(`Synced ${res.count} offline dictionary entries`);
                } catch {
                  toast.error("Failed to sync offline dictionaries");
                }
              })
            }
          >
            <Database className="h-4 w-4" />
            <span>Sync Offline Dictionaries (IndexedDB)</span>
          </CommandItem>
          {canInstall && (
            <CommandItem onSelect={() => run(() => installPwa())}>
              <Download className="h-4 w-4" />
              <span>Install Maktaba PWA App</span>
            </CommandItem>
          )}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
