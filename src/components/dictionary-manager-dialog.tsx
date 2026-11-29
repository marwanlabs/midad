"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BookA, Check, Download, FolderOpen, Loader2, Trash2, Upload } from "lucide-react";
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
import { getDictionaryCount, syncDictionariesToIndexedDB } from "@/lib/dictionary-db";
import { useI18n } from "@/lib/i18n";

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
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [cachedCount, setCachedCount] = useState<number>(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const [res, count] = await Promise.all([
        fetch("/api/dictionaries/catalog"),
        getDictionaryCount().catch(() => 0),
      ]);
      setCachedCount(count);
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
      setCachedCount(synced.count);
      setCatalog((prev) =>
        prev.map((c) => (c.id === item.id ? { ...c, installed: true } : c))
      );
      toast.success(`Downloaded "${item.name}" (${synced.count} offline entries cached)`);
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
      const synced = await syncDictionariesToIndexedDB(true);
      setCachedCount(synced.count);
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

  async function handleUploadCustom(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const formData = new FormData();
      for (const f of Array.from(files)) {
        formData.append("files", f);
      }
      const res = await fetch("/api/dictionaries/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      const synced = await syncDictionariesToIndexedDB(true);
      setCachedCount(synced.count);
      toast.success(
        `Uploaded ${data.savedFiles.length} file(s) (${synced.count} total offline entries)`
      );
      loadCatalog();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload dictionary");
    } finally {
      setUploading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="ghost" size="sm">
            <BookA className="h-4 w-4" />
            <span className="hidden lg:inline">{t("dictionaries")}</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("dictionaries")}</DialogTitle>
          <DialogDescription>
            Download starter packs or upload full StarDict (<code>.ifo/.idx/.dict</code>),{" "}
            <code>.json</code>, or <code>.tsv</code> dictionaries. Multiple dictionaries per language are supported.
          </DialogDescription>
        </DialogHeader>

        {/* Storage info + Custom Upload */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/40 p-3 text-xs">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 font-medium">
              <FolderOpen className="h-3.5 w-3.5 text-primary" />
              <span>Disk: <code>data/dictionaries/</code></span>
            </div>
            <div className="text-muted-foreground">
              Offline IndexedDB Cache: <strong>{cachedCount}</strong> entries (+ auto-caches every online lookup)
            </div>
          </div>

          <div>
            <Button
              size="sm"
              variant="secondary"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              {t("uploadDict")}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".ifo,.idx,.dict,.dz,.json,.tsv"
              className="hidden"
              onChange={(e) => {
                handleUploadCustom(e.target.files);
                e.target.value = "";
              }}
            />
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="max-h-[50dvh] space-y-2.5 overflow-y-auto pe-1">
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
                    {item.entryCount} starter entries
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
