"use client";

import { useCallback, useEffect, useState } from "react";
import { BookA, Check, Download, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { syncDictionariesToIndexedDB } from "@/lib/dictionary-db";

interface CatalogItem {
  id: string;
  name: string;
  description: string;
  sourceLang: string;
  targetLang: string;
  entryCount: number;
  installed: boolean;
}

export function DictionaryManagerDialog({ trigger }: { trigger?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/dictionaries/catalog");
      if (res.ok) {
        const data = await res.json();
        setCatalog(data.catalog || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) loadCatalog();
  }, [open, loadCatalog]);

  async function handleDownload(item: CatalogItem) {
    setBusyId(item.id);
    try {
      const res = await fetch("/api/dictionaries/catalog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
      if (!res.ok) throw new Error();
      const synced = await syncDictionariesToIndexedDB(true);
      setCatalog((prev) =>
        prev.map((c) => (c.id === item.id ? { ...c, installed: true } : c))
      );
      toast.success(`Downloaded "${item.name}" (${synced.count} total offline entries ready)`);
    } catch {
      toast.error("Failed to download dictionary");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemove(item: CatalogItem) {
    setBusyId(item.id);
    try {
      const res = await fetch(`/api/dictionaries/catalog?id=${encodeURIComponent(item.id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error();
      await syncDictionariesToIndexedDB(true);
      setCatalog((prev) =>
        prev.map((c) => (c.id === item.id ? { ...c, installed: false } : c))
      );
      toast.success(`Removed "${item.name}"`);
    } catch {
      toast.error("Failed to remove dictionary");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="ghost" size="sm">
            <BookA className="h-4 w-4" />
            <span className="hidden lg:inline">Dictionaries</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Offline Dictionaries</DialogTitle>
          <DialogDescription>
            Download dictionaries for instant offline word lookups while reading. You can also mount StarDict files into <code>/data/dictionaries</code>.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="max-h-[60dvh] space-y-2.5 overflow-y-auto pr-1">
            {catalog.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-3 rounded-xl border bg-card p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold" dir="auto">
                      {item.name}
                    </span>
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase text-muted-foreground">
                      {item.sourceLang} → {item.targetLang}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{item.description}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {item.entryCount} entries
                  </p>
                </div>

                <div className="shrink-0">
                  {item.installed ? (
                    <div className="flex items-center gap-1">
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        <Check className="h-3.5 w-3.5" />
                        Installed
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        disabled={busyId === item.id}
                        onClick={() => handleRemove(item)}
                        title="Remove dictionary"
                      >
                        {busyId === item.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === item.id}
                      onClick={() => handleDownload(item)}
                    >
                      {busyId === item.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Download className="h-4 w-4" />
                      )}
                      Download
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
