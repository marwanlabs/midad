"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SignedIn, UserButton } from "@clerk/nextjs";
import {
  BookA,
  BookMarked,
  Download,
  Keyboard,
  Layers,
  Library,
  Moon,
  Search,
  Settings,
  Sun,
  WifiOff,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { ExportDialog } from "./export-dialog";
import { GlobalSearchDrawer } from "./global-search-drawer";
import { MidadLogo } from "./midad-logo";
import { DictionaryManagerDialog } from "./dictionary-manager-dialog";
import { openCommandPalette } from "./command-palette";
import { useAppTheme } from "./theme-provider";
import { usePwa } from "./pwa-register";
import { useI18n } from "@/lib/i18n";

export function AppHeader({ rightSlot }: { rightSlot?: React.ReactNode }) {
  const pathname = usePathname();
  const { isDark, toggleTheme } = useAppTheme();
  const { isOnline, pendingSync, canInstall, installPwa } = usePwa();
  const { t } = useI18n();

  return (
    <>
      {/* Desktop Sidebar (md+) */}
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-60 flex-col border-e bg-card/80 backdrop-blur-md md:flex">
        {/* Brand Logo */}
        <div className="flex h-16 items-center gap-2.5 px-4">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <MidadLogo className="h-9 w-9 shrink-0 rounded-xl shadow-sm" />
            <div className="flex flex-col">
              <span className="text-base leading-none">{t("appName")}</span>
              <span className="mt-0.5 text-[11px] font-normal text-muted-foreground">
                EPUB Reader
              </span>
            </div>
          </Link>
        </div>

        {/* Ctrl+K Quick Search Pill */}
        <div className="px-3 pb-3">
          <Button
            variant="outline"
            size="sm"
            onClick={openCommandPalette}
            className="h-9 w-full justify-between bg-background/60 px-3 text-xs text-muted-foreground"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5" />
              <span>Quick Actions...</span>
            </span>
            <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">
              Ctrl+K
            </kbd>
          </Button>
        </div>

        <Separator />

        {/* Primary Navigation */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
          <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Menu
          </p>
          <Button
            asChild
            variant={pathname === "/" ? "secondary" : "ghost"}
            className="w-full justify-start gap-2.5"
            size="sm"
          >
            <Link href="/">
              <Library className="h-4 w-4" />
              {t("library")}
            </Link>
          </Button>
          <Button
            asChild
            variant={pathname === "/review" ? "secondary" : "ghost"}
            className="w-full justify-start gap-2.5"
            size="sm"
          >
            <Link href="/review">
              <Layers className="h-4 w-4" />
              {t("review")}
            </Link>
          </Button>
          <Button
            asChild
            variant={pathname === "/vocabulary" ? "secondary" : "ghost"}
            className="w-full justify-start gap-2.5"
            size="sm"
          >
            <Link href="/vocabulary">
              <BookMarked className="h-4 w-4" />
              {t("vocabulary")}
            </Link>
          </Button>
          <Button
            asChild
            variant={pathname === "/settings" ? "secondary" : "ghost"}
            className="w-full justify-start gap-2.5"
            size="sm"
          >
            <Link href="/settings">
              <Settings className="h-4 w-4" />
              {t("settings")}
            </Link>
          </Button>

          <Separator className="my-3" />

          <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Tools
          </p>
          <GlobalSearchDrawer
            trigger={
              <Button variant="ghost" size="sm" className="w-full justify-start gap-2.5">
                <Search className="h-4 w-4" />
                {t("searchLibrary")}
              </Button>
            }
          />
          <DictionaryManagerDialog
            trigger={
              <Button variant="ghost" size="sm" className="w-full justify-start gap-2.5">
                <BookA className="h-4 w-4" />
                {t("dictionaries")}
              </Button>
            }
          />
          <ExportDialog
            trigger={
              <Button variant="ghost" size="sm" className="w-full justify-start gap-2.5">
                <Download className="h-4 w-4" />
                Backup &amp; Export
              </Button>
            }
          />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => window.dispatchEvent(new Event("maktaba-open-shortcuts"))}
            className="w-full justify-start gap-2.5"
          >
            <Keyboard className="h-4 w-4" />
            <span>Shortcuts</span>
            <kbd className="ms-auto rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">
              ?
            </kbd>
          </Button>
        </nav>

        {/* Sidebar Footer */}
        <div className="space-y-2 border-t p-3">
          {!isOnline && (
            <Badge variant="destructive" className="w-full justify-center gap-1 text-[11px]">
              <WifiOff className="h-3 w-3" />
              Offline{pendingSync > 0 ? ` (${pendingSync} pending)` : ""}
            </Badge>
          )}
          {canInstall && (
            <Button variant="outline" size="sm" onClick={installPwa} className="w-full">
              <Download className="h-3.5 w-3.5" />
              Install App
            </Button>
          )}
          <div className="flex items-center justify-between gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleTheme}
              className="flex-1 justify-start gap-2 text-xs"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              {isDark ? "Light Mode" : "Dark Mode"}
            </Button>
            {Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) && (
              <SignedIn>
                <UserButton afterSignOutUrl="/sign-in" />
              </SignedIn>
            )}
          </div>
        </div>
      </aside>

      {/* Top Bar (Mobile full header / Desktop slim action bar when rightSlot exists) */}
      <header className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur-md md:ps-60">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight md:hidden">
            <MidadLogo className="h-8 w-8 shrink-0 rounded-lg shadow-xs" />
            <span className="text-base">{t("appName")}</span>
          </Link>

          <div className="hidden text-sm font-medium text-muted-foreground md:block">
            {pathname === "/"
              ? t("myLibrary")
              : pathname === "/review"
                ? t("review")
                : pathname === "/vocabulary"
                  ? t("vocabulary")
                  : pathname === "/settings"
                    ? t("settings")
                    : t("appName")}
          </div>

          <div className="flex items-center gap-1.5">
            {!isOnline && (
              <Badge variant="destructive" className="gap-1 text-[11px] md:hidden">
                <WifiOff className="h-3 w-3" />
                Offline
              </Badge>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle dark mode"
              className="md:hidden"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            {rightSlot}
            <div className="md:hidden">
              {Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) && (
                <SignedIn>
                  <UserButton afterSignOutUrl="/sign-in" />
                </SignedIn>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t bg-background/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
        <Link
          href="/"
          className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium ${
            pathname === "/" ? "text-primary" : "text-muted-foreground"
          }`}
        >
          <Library className="h-5 w-5" />
          {t("library")}
        </Link>

        <GlobalSearchDrawer
          trigger={
            <button
              type="button"
              className="flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium text-muted-foreground"
            >
              <Search className="h-5 w-5" />
              {t("search")}
            </button>
          }
        />

        <Link
          href="/review"
          className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium ${
            pathname === "/review" ? "text-primary" : "text-muted-foreground"
          }`}
        >
          <Layers className="h-5 w-5" />
          {t("reviewShort")}
        </Link>

        <Link
          href="/vocabulary"
          className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium ${
            pathname === "/vocabulary" ? "text-primary" : "text-muted-foreground"
          }`}
        >
          <BookMarked className="h-5 w-5" />
          {t("vocabShort")}
        </Link>

        <DictionaryManagerDialog
          trigger={
            <button
              type="button"
              className="flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium text-muted-foreground"
            >
              <BookA className="h-5 w-5" />
              {t("dictsShort")}
            </button>
          }
        />

        <Link
          href="/settings"
          className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium ${
            pathname === "/settings" ? "text-primary" : "text-muted-foreground"
          }`}
        >
          <Settings className="h-5 w-5" />
          {t("settings")}
        </Link>
      </nav>
    </>
  );
}
