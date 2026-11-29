"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookMarked, BookOpen, Database, Download, Library, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ExportDialog } from "./export-dialog";
import { GlobalSearchDrawer } from "./global-search-drawer";
import { syncDictionariesToIndexedDB } from "@/lib/dictionary-db";

export function AppHeader({ rightSlot }: { rightSlot?: React.ReactNode }) {
  const pathname = usePathname();

  async function handleSyncDict() {
    try {
      const res = await syncDictionariesToIndexedDB(true);
      toast.success(`Synced ${res.count} dictionary entries for offline use`);
    } catch {
      toast.error("Failed to sync offline dictionaries");
    }
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <BookOpen className="h-4 w-4" />
            </div>
            <span className="text-base">Maktaba</span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            <Button
              asChild
              variant={pathname === "/" ? "secondary" : "ghost"}
              size="sm"
            >
              <Link href="/">
                <Library className="h-4 w-4" />
                Library
              </Link>
            </Button>
            <Button
              asChild
              variant={pathname === "/vocabulary" ? "secondary" : "ghost"}
              size="sm"
            >
              <Link href="/vocabulary">
                <BookMarked className="h-4 w-4" />
                Vocabulary
              </Link>
            </Button>
            <GlobalSearchDrawer />
            <ExportDialog />
            <Button
              variant="ghost"
              size="sm"
              onClick={handleSyncDict}
              title="Sync offline dictionary cache"
            >
              <Database className="h-4 w-4" />
              <span className="hidden lg:inline">Sync Dict</span>
            </Button>
          </nav>

          <div className="flex items-center gap-2">{rightSlot}</div>
        </div>
      </header>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t bg-background/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
        <Link
          href="/"
          className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-medium ${
            pathname === "/" ? "text-primary" : "text-muted-foreground"
          }`}
        >
          <Library className="h-5 w-5" />
          Library
        </Link>

        <GlobalSearchDrawer
          trigger={
            <button
              type="button"
              className="flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-medium text-muted-foreground"
            >
              <Search className="h-5 w-5" />
              Search
            </button>
          }
        />

        <Link
          href="/vocabulary"
          className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-medium ${
            pathname === "/vocabulary" ? "text-primary" : "text-muted-foreground"
          }`}
        >
          <BookMarked className="h-5 w-5" />
          Vocab
        </Link>

        <ExportDialog
          trigger={
            <button
              type="button"
              className="flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-medium text-muted-foreground"
            >
              <Download className="h-5 w-5" />
              Export
            </button>
          }
        />
      </nav>
    </>
  );
}
