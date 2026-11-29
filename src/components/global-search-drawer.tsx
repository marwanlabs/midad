"use client";

import { useState } from "react";
import Link from "next/link";
import { BookOpen, Highlighter, Loader2, Search } from "lucide-react";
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
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [bookResults, setBookResults] = useState<BookHit[]>([]);
  const [annotationResults, setAnnotationResults] = useState<AnnotationHit[]>([]);
  const [searched, setSearched] = useState(false);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setLoading(true);
    setSearched(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`);
      if (res.ok) {
        const data = await res.json();
        setBookResults(data.bookResults || []);
        setAnnotationResults(data.annotationResults || []);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        {trigger || (
          <Button variant="outline" size="sm">
            <Search className="h-4 w-4" />
            <span className="hidden sm:inline">Search Library</span>
          </Button>
        )}
      </DrawerTrigger>
      <DrawerContent className="max-h-[88dvh]">
        <DrawerHeader>
          <DrawerTitle>Global Library Search</DrawerTitle>
          <DrawerDescription>
            Arabic tashkeel-agnostic &amp; English full-text search across all books and notes.
          </DrawerDescription>
        </DrawerHeader>

        <form onSubmit={handleSearch} className="flex gap-2 px-4 pb-3">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Arabic or English words..."
            dir="auto"
            autoFocus
          />
          <Button type="submit" disabled={loading || query.trim().length < 2}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          </Button>
        </form>

        <ScrollArea className="flex-1 px-4 pb-6">
          {!searched && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Enter at least 2 characters to search across your entire library.
            </p>
          )}

          {searched && !loading && bookResults.length === 0 && annotationResults.length === 0 && (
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
              {bookResults.map((hit, idx) => (
                <Link
                  key={`${hit.bookId}-${hit.chapterId}-${idx}`}
                  href={`/read/${hit.bookId}`}
                  onClick={() => setOpen(false)}
                  className="block rounded-xl border bg-card p-3 transition-colors hover:bg-accent"
                >
                  <div className="text-sm font-medium">{hit.bookTitle}</div>
                  <p
                    className="mt-1 line-clamp-3 text-xs text-muted-foreground"
                    dir="auto"
                  >
                    {hit.snippet.replace(/<<|>>/g, "")}
                  </p>
                </Link>
              ))}
            </div>
          )}

          {annotationResults.length > 0 && (
            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Highlighter className="h-3.5 w-3.5" />
                Highlights &amp; Notes ({annotationResults.length})
              </h3>
              {annotationResults.map((ann) => (
                <Link
                  key={ann.id}
                  href={`/read/${ann.bookId}?cfi=${encodeURIComponent(ann.cfiRange)}`}
                  onClick={() => setOpen(false)}
                  className="block rounded-xl border bg-card p-3 transition-colors hover:bg-accent"
                >
                  <div className="text-xs font-medium text-muted-foreground">
                    {ann.bookTitle}
                  </div>
                  <p className="mt-1 text-sm" dir="auto">
                    &ldquo;{ann.highlightedText}&rdquo;
                  </p>
                  {ann.noteContent && (
                    <p className="mt-1 text-xs text-primary" dir="auto">
                      Note: {ann.noteContent}
                    </p>
                  )}
                </Link>
              ))}
            </div>
          )}
        </ScrollArea>
      </DrawerContent>
    </Drawer>
  );
}
