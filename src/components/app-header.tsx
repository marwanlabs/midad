"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SignedIn, UserButton } from "@clerk/nextjs";
import {
  BookA,
  BookMarked,
  BookOpen,
  Download,
  Library,
  Moon,
  Search,
  Settings,
  Sun,
  WifiOff,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ExportDialog } from "./export-dialog";
import { GlobalSearchDrawer } from "./global-search-drawer";
import { DictionaryManagerDialog } from "./dictionary-manager-dialog";
import { openCommandPalette } from "./command-palette";
import { useAppTheme } from "./theme-provider";
import { usePwa } from "./pwa-register";
import { useI18n } from "@/lib/i18n";

export function AppHeader({ rightSlot }: { rightSlot?: React.ReactNode }) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useAppTheme();
  const { isOnline, pendingSync, canInstall, installPwa } = usePwa();
  const { t } = useI18n();

  return (
    <>
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.svg" alt="Maktaba" className="h-8 w-8 rounded-lg shadow-xs" />
            <span className="text-base">{t("appName")}</span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            <Button
              asChild
              variant={pathname === "/" ? "secondary" : "ghost"}
              size="sm"
            >
              <Link href="/">
                <Library className="h-4 w-4" />
                {t("library")}
              </Link>
            </Button>
            <Button
              asChild
              variant={pathname === "/vocabulary" ? "secondary" : "ghost"}
              size="sm"
            >
              <Link href="/vocabulary">
                <BookMarked className="h-4 w-4" />
                {t("vocabulary")}
              </Link>
            </Button>
            <GlobalSearchDrawer />
            <DictionaryManagerDialog />
            <ExportDialog />
            <Button
              asChild
              variant={pathname === "/settings" ? "secondary" : "ghost"}
              size="sm"
            >
              <Link href="/settings">
                <Settings className="h-4 w-4" />
                {t("settings")}
              </Link>
            </Button>
          </nav>

          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              onClick={openCommandPalette}
              className="hidden h-8 gap-1.5 px-2.5 text-xs text-muted-foreground lg:inline-flex"
              title="Command Palette (Ctrl+K)"
            >
              <Search className="h-3.5 w-3.5" />
              <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">
                Ctrl+K
              </kbd>
            </Button>
            {!isOnline && (
              <Badge variant="destructive" className="gap-1 text-[11px]">
                <WifiOff className="h-3 w-3" />
                Offline{pendingSync > 0 ? ` (${pendingSync})` : ""}
              </Badge>
            )}
            {canInstall && (
              <Button
                variant="outline"
                size="sm"
                onClick={installPwa}
                className="hidden sm:inline-flex"
              >
                <Download className="h-3.5 w-3.5" />
                Install
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle dark mode"
              title={theme === "dark" ? "Switch to Light mode" : "Switch to Dark mode"}
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>
            {rightSlot}
            {Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) && (
              <SignedIn>
                <UserButton afterSignOutUrl="/sign-in" />
              </SignedIn>
            )}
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
