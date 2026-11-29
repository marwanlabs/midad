"use client";

import { useRef, useState } from "react";
import { CheckCircle2, Loader2, Upload, XCircle } from "lucide-react";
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
import { useI18n } from "@/lib/i18n";

interface UploadQueueItem {
  name: string;
  status: "pending" | "uploading" | "done" | "error";
  detail?: string;
}

export function UploadBookDialog({ onUploaded }: { onUploaded: () => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  async function uploadFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList).filter((f) =>
      f.name.toLowerCase().endsWith(".epub")
    );

    if (files.length === 0) {
      toast.error("Please select one or more valid .epub files");
      return;
    }

    setUploading(true);
    setQueue(files.map((f) => ({ name: f.name, status: "pending" })));

    let successCount = 0;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setQueue((prev) =>
        prev.map((item, idx) =>
          idx === i ? { ...item, status: "uploading" } : item
        )
      );

      try {
        const formData = new FormData();
        formData.append("file", file);

        const res = await fetch("/api/books/upload", {
          method: "POST",
          body: formData,
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Upload failed");
        }

        successCount++;
        setQueue((prev) =>
          prev.map((item, idx) =>
            idx === i
              ? {
                  ...item,
                  status: "done",
                  detail: `${data.book.chaptersIndexed} chapters indexed`,
                }
              : item
          )
        );
      } catch (err) {
        setQueue((prev) =>
          prev.map((item, idx) =>
            idx === i
              ? {
                  ...item,
                  status: "error",
                  detail: err instanceof Error ? err.message : "Failed",
                }
              : item
          )
        );
      }
    }

    setUploading(false);

    if (successCount > 0) {
      toast.success(
        `Added ${successCount} of ${files.length} book${files.length === 1 ? "" : "s"}`
      );
      onUploaded();
      if (successCount === files.length) {
        setTimeout(() => {
          setOpen(false);
          setQueue([]);
        }, 700);
      }
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!uploading) {
          setOpen(next);
          if (!next) setQueue([]);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" className="gap-1.5">
          <Upload className="h-4 w-4" />
          <span>{t("uploadEpub")}</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Upload DRM-Free EPUBs</DialogTitle>
          <DialogDescription>
            Select or drag one or multiple <code>.epub</code> files. Metadata, cover art, and full Arabic/English text will be indexed automatically.
          </DialogDescription>
        </DialogHeader>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            if (!uploading && e.dataTransfer.files?.length) {
              uploadFiles(e.dataTransfer.files);
            }
          }}
          onClick={() => !uploading && inputRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
            dragActive
              ? "border-primary bg-primary/5"
              : "border-border hover:border-primary/50 hover:bg-accent/50"
          }`}
        >
          {uploading ? (
            <>
              <Loader2 className="h-9 w-9 animate-spin text-primary" />
              <p className="mt-3 text-sm font-medium">
                Uploading &amp; indexing books...
              </p>
            </>
          ) : (
            <>
              <Upload className="h-9 w-9 text-muted-foreground" />
              <p className="mt-3 text-sm font-medium">
                Tap to choose or drag multiple <code>.epub</code> files here
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Batch upload supported • Stored in /data/epubs
              </p>
            </>
          )}
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".epub,application/epub+zip"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) {
                uploadFiles(e.target.files);
              }
              e.target.value = "";
            }}
          />
        </div>

        {queue.length > 0 && (
          <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-xl border bg-muted/30 p-2.5">
            {queue.map((item, idx) => (
              <div
                key={`${item.name}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-lg bg-background px-2.5 py-2 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium" dir="auto">
                    {item.name}
                  </div>
                  {item.detail && (
                    <div className="text-[11px] text-muted-foreground">
                      {item.detail}
                    </div>
                  )}
                </div>
                <div className="shrink-0">
                  {item.status === "uploading" && (
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  )}
                  {item.status === "done" && (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  )}
                  {item.status === "error" && (
                    <XCircle className="h-4 w-4 text-destructive" />
                  )}
                  {item.status === "pending" && (
                    <span className="text-[11px] text-muted-foreground">Queued</span>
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
