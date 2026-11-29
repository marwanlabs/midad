"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, Loader2, MoreVertical, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppHeader } from "@/components/app-header";
import { UploadBookDialog } from "@/components/upload-book-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { syncDictionariesToIndexedDB } from "@/lib/dictionary-db";

interface BookItem {
  id: string;
  title: string;
  author: string | null;
  language: string;
  hasCover: boolean;
  progress: {
    currentCfi: string;
    progressPercentage: number;
  } | null;
  annotationsCount: number;
  vocabularyCount: number;
}

export default function LibraryPage() {
  const [books, setBooks] = useState<BookItem[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchBooks = useCallback(async () => {
    try {
      const res = await fetch("/api/books");
      if (res.ok) {
        const data = await res.json();
        setBooks(data.books || []);
      }
    } catch {
      toast.error("Could not load library");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBooks();
    // Pre-warm offline IndexedDB dictionary cache in background
    syncDictionariesToIndexedDB().catch(() => {});
  }, [fetchBooks]);

  async function handleDelete(book: BookItem) {
    try {
      const res = await fetch(`/api/books/${book.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setBooks((prev) => prev.filter((b) => b.id !== book.id));
      toast.success(`Removed "${book.title}"`);
    } catch {
      toast.error("Failed to delete book");
    }
  }

  return (
    <div className="min-h-dvh pb-20 md:pb-8">
      <AppHeader rightSlot={<UploadBookDialog onUploaded={fetchBooks} />} />

      <main className="mx-auto max-w-6xl px-4 py-6">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">My Library</h1>
            <p className="text-sm text-muted-foreground">
              {books.length} {books.length === 1 ? "book" : "books"} ready for offline reading
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
          </div>
        ) : books.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-card/50 px-6 py-20 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <BookOpen className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-lg font-semibold">Your shelf is empty</h2>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              Upload your first DRM-free Arabic or English EPUB to start reading, highlighting, and building your vocabulary.
            </p>
            <div className="mt-5">
              <UploadBookDialog onUploaded={fetchBooks} />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {books.map((book) => {
              const pct = Math.round(book.progress?.progressPercentage ?? 0);
              return (
                <div
                  key={book.id}
                  className="group relative flex flex-col overflow-hidden rounded-2xl border bg-card shadow-xs transition-shadow hover:shadow-md"
                >
                  <Link href={`/read/${book.id}`} className="block">
                    <div className="relative aspect-[2/3] w-full overflow-hidden bg-muted">
                      {book.hasCover ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`/api/books/${book.id}/cover`}
                          alt={book.title}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950 p-4 text-center text-white">
                          <BookOpen className="mb-2 h-8 w-8 opacity-60" />
                          <span className="line-clamp-3 text-xs font-medium" dir="auto">
                            {book.title}
                          </span>
                        </div>
                      )}
                      <span className="absolute left-2 top-2 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white backdrop-blur-xs">
                        {book.language}
                      </span>
                    </div>
                  </Link>

                  <div className="flex flex-1 flex-col justify-between p-3">
                    <div className="flex items-start justify-between gap-1">
                      <Link href={`/read/${book.id}`} className="min-w-0 flex-1">
                        <h3
                          className="line-clamp-2 text-sm font-semibold leading-snug"
                          dir="auto"
                        >
                          {book.title}
                        </h3>
                        {book.author && (
                          <p
                            className="mt-0.5 truncate text-xs text-muted-foreground"
                            dir="auto"
                          >
                            {book.author}
                          </p>
                        )}
                      </Link>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 shrink-0"
                            aria-label="Book options"
                          >
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive"
                            onClick={() => handleDelete(book)}
                          >
                            <Trash2 className="h-4 w-4" />
                            Delete Book
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    <div className="mt-3">
                      <div className="mb-1 flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>{pct > 0 ? `${pct}% read` : "New"}</span>
                        {book.annotationsCount > 0 && (
                          <span>{book.annotationsCount} notes</span>
                        )}
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
