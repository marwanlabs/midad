"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, Highlighter, Loader2, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useI18n } from "@/lib/i18n";
import { isArabicText } from "@/lib/utils";

interface BookHit {
  bookId: string;
  bookTitle: string;
  bookAuthor: string | null;
  chapterId: string | null;
  snippet: string;
}

interface AnnotationHit {
  id: string;
  bookId: string;
  bookTitle: string;
  cfiRange: string;
  highlightedText: string;
  noteContent: string | null;
  colorCode: string | null;
}

export function GlobalSearchDrawer({ trigger }: { trigger?: React.ReactNode }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [bookResults, setBookResults] = useState<BookHit[]>([]);
  const [annotationResults, setAnnotationResults] = useState<AnnotationHit[]>([]);

  // Live search while typing (280ms debounce + AbortController)
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setBookResults([]);
      setAnnotationResults([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = await res.json();
          setBookResults(data.bookResults || []);
          setAnnotationResults(data.annotationResults || []);
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setBookResults([]);
          setAnnotationResults([]);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        {trigger || (
          <Button variant="outline" size="sm">
            <Search className="h-4 w-4" />
            <span className="hidden sm:inline">{t("searchLibrary")}</span>
          </Button>
        )}
      </DrawerTrigger>
      <DrawerContent className="max-h-[88dvh]">
        <DrawerHeader>
          <DrawerTitle>{t("searchLibrary")}</DrawerTitle>
          <DrawerDescription>
            Live Arabic tashkeel-agnostic &amp; English full-text search across all books and notes.
          </DrawerDescription>
        </DrawerHeader>

        <div className="relative px-4 pb-3">
          <Search className="pointer-events-none absolute start-7 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type to search Arabic or English..."
            className="ps-9 pe-9"
            dir="auto"
            autoFocus
          />
          {loading && (
            <Loader2 className="absolute end-7 top-3 h-4 w-4 animate-spin text-muted-foreground" />
          )}
        </div>

        <ScrollArea className="flex-1 px-4 pb-6">
          {query.trim().length < 2 && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Start typing (2+ characters) for instant live results.
            </p>
          )}

          {query.trim().length >= 2 &&
            !loading &&
            bookResults.length === 0 &&
            annotationResults.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No matches found for &ldquo;{query}&rdquo;.
              </p>
            )}

          {bookResults.length > 0 && (
            <div className="mb-4 space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <BookOpen className="h-3.5 w-3.5" />
                Book Passages ({bookResults.length})
              </h3>
              {bookResults.map((hit, idx) => {
                const snippet = hit.snippet.replace(/<<|>>/g, "");
                const rtl = isArabicText(snippet);
                return (
                  <Link
                    key={`${hit.bookId}-${hit.chapterId}-${idx}`}
                    href={`/read/${hit.bookId}`}
                    onClick={() => setOpen(false)}
                    dir={rtl ? "rtl" : "ltr"}
                    className="block rounded-xl border bg-card p-3 text-start transition-colors hover:bg-accent"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold">{hit.bookTitle}</span>
                      {hit.bookAuthor && (
                        <Badge variant="secondary" className="text-[10px]">
                          {hit.bookAuthor}
                        </Badge>
                      )}
                      {hit.chapterId && (
                        <Badge variant="outline" className="text-[10px]">
                          {hit.chapterId}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1.5 line-clamp-3 text-xs text-muted-foreground">
                      {snippet}
                    </p>
                  </Link>
                );
              })}
            </div>
          )}

          {annotationResults.length > 0 && (
            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Highlighter className="h-3.5 w-3.5" />
                Highlights &amp; Notes ({annotationResults.length})
              </h3>
              {annotationResults.map((ann) => {
                const rtl = isArabicText(ann.highlightedText);
                return (
                  <Link
                    key={ann.id}
                    href={`/read/${ann.bookId}?cfi=${encodeURIComponent(ann.cfiRange)}`}
                    onClick={() => setOpen(false)}
                    dir={rtl ? "rtl" : "ltr"}
                    className="block rounded-xl border bg-card p-3 text-start transition-colors hover:bg-accent"
                  >
                    <div className="text-xs font-medium text-muted-foreground">
                      {ann.bookTitle}
                    </div>
                    <p className="mt-1 text-sm">&ldquo;{ann.highlightedText}&rdquo;</p>
                    {ann.noteContent && (
                      <p className="mt-1 text-xs text-primary">
                        Note: {ann.noteContent}
                      </p>
                    )}
                  </Link>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </DrawerContent>
    </Drawer>
  );
}
