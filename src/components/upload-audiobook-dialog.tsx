"use client";

import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, CheckCircle2, Headphones, Loader2, Upload, X, XCircle } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { naturalCompare } from "@/lib/audiobook-position";

const ACCEPT = ".mp3,.m4a,.m4b,.aac,.ogg,.opus,.oga,.wav,.flac,audio/*";
const AUDIO_RE = /\.(mp3|m4a|m4b|aac|ogg|opus|oga|wav|flac)$/i;

interface QueueItem {
  file: File;
  status: "pending" | "uploading" | "done" | "error";
  progress: number;
  detail?: string;
}

function putFile(
  url: string,
  file: File,
  onProgress: (pct: number) => void,
  signal: AbortSignal
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress((e.loaded / e.total) * 100);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let msg = `Upload failed (${xhr.status})`;
      try {
        msg = JSON.parse(xhr.responseText).error || msg;
      } catch {
        // ignore
      }
      reject(new Error(msg));
    };
    xhr.onerror = () => reject(new Error("Network error during upload"));
    xhr.onabort = () => reject(new Error("Cancelled"));
    signal.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(file);
  });
}

export function UploadAudiobookDialog({ onUploaded }: { onUploaded: () => void }) {
  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [books, setBooks] = useState<{ id: string; title: string }[]>([]);
  const [linkedBookId, setLinkedBookId] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  function addFiles(list: FileList | File[]) {
    const files = Array.from(list).filter((f) => AUDIO_RE.test(f.name));
    if (files.length === 0) {
      toast.error("Please choose audio files (mp3, m4a, m4b, ogg, wav, flac…)");
      return;
    }
    setQueue((prev) => {
      const merged = [...prev, ...files.map((file) => ({ file, status: "pending" as const, progress: 0 }))];
      return merged.sort((a, b) => naturalCompare(a.file.name, b.file.name));
    });
  }

  function move(i: number, d: number) {
    setQueue((prev) => {
      const j = i + d;
      if (j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }

  async function loadBooks() {
    try {
      const res = await fetch("/api/books");
      if (res.ok) {
        const d = await res.json();
        setBooks((d.books || []).map((b: { id: string; title: string }) => ({ id: b.id, title: b.title })));
      }
    } catch {
      // optional
    }
  }

  async function startUpload() {
    if (queue.length === 0 || uploading) return;
    setUploading(true);
    const controller = new AbortController();
    abortRef.current = controller;
    let audiobookId: string | null = null;

    try {
      const created = await fetch("/api/audiobooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim() || undefined,
          author: author.trim() || undefined,
          linkedBookId: linkedBookId || null,
        }),
      });
      if (!created.ok) throw new Error("Could not create audiobook");
      audiobookId = (await created.json()).audiobook.id as string;

      for (let i = 0; i < queue.length; i++) {
        setQueue((p) => p.map((q, idx) => (idx === i ? { ...q, status: "uploading" } : q)));
        try {
          await putFile(
            `/api/audiobooks/${audiobookId}/tracks?index=${i}&filename=${encodeURIComponent(queue[i].file.name)}`,
            queue[i].file,
            (pct) => setQueue((p) => p.map((q, idx) => (idx === i ? { ...q, progress: pct } : q))),
            controller.signal
          );
          setQueue((p) => p.map((q, idx) => (idx === i ? { ...q, status: "done", progress: 100 } : q)));
        } catch (e) {
          const detail = e instanceof Error ? e.message : "Failed";
          setQueue((p) => p.map((q, idx) => (idx === i ? { ...q, status: "error", detail } : q)));
          throw e;
        }
      }

      const fin = await fetch(`/api/audiobooks/${audiobookId}/finalize`, { method: "POST" });
      if (!fin.ok) throw new Error("Could not finalize audiobook");
      toast.success("Audiobook added");
      onUploaded();
      setOpen(false);
      setQueue([]);
      setTitle("");
      setAuthor("");
      setLinkedBookId("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
      if (audiobookId) {
        // remove the half-created audiobook
        fetch(`/api/audiobooks/${audiobookId}`, { method: "DELETE" }).catch(() => {});
      }
    } finally {
      setUploading(false);
      abortRef.current = null;
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o && uploading) {
          abortRef.current?.abort();
        }
        setOpen(o);
        if (o) void loadBooks();
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5">
          <Headphones className="h-4 w-4" />
          <span className="hidden sm:inline">Audiobook</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add audiobook</DialogTitle>
          <DialogDescription>
            Upload one file, or one file per chapter. They are ordered by name; you can reorder them.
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
            if (!uploading) addFiles(e.dataTransfer.files);
          }}
          onClick={() => !uploading && inputRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center text-sm transition-colors ${
            dragActive ? "border-primary bg-primary/5" : "border-border"
          }`}
        >
          <Upload className="h-6 w-6 text-muted-foreground" />
          <span>Drop audio files here or click to browse</span>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files) addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>

        {queue.length > 0 && (
          <ul className="max-h-52 space-y-1 overflow-y-auto text-sm">
            {queue.map((q, i) => (
              <li key={`${q.file.name}-${i}`} className="rounded-lg border px-2.5 py-1.5">
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate">{q.file.name}</span>
                  {q.status === "uploading" && <Loader2 className="h-4 w-4 animate-spin" />}
                  {q.status === "done" && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
                  {q.status === "error" && <XCircle className="h-4 w-4 text-destructive" />}
                  {q.status === "pending" && !uploading && (
                    <>
                      <button type="button" aria-label="Move up" onClick={() => move(i, -1)}>
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button type="button" aria-label="Move down" onClick={() => move(i, 1)}>
                        <ArrowDown className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Remove"
                        onClick={() => setQueue((p) => p.filter((_, idx) => idx !== i))}
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
                {q.status === "uploading" && (
                  <div className="mt-1 h-1 overflow-hidden rounded-full bg-muted">
                    <div className="h-full bg-primary" style={{ width: `${q.progress}%` }} />
                  </div>
                )}
                {q.detail && <p className="mt-1 text-xs text-destructive">{q.detail}</p>}
              </li>
            ))}
          </ul>
        )}

        <div className="grid gap-2">
          <Input
            placeholder="Title (optional, read from tags)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={uploading}
          />
          <Input
            placeholder="Author (optional)"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            disabled={uploading}
          />
          {books.length > 0 && (
            <select
              value={linkedBookId}
              onChange={(e) => setLinkedBookId(e.target.value)}
              disabled={uploading}
              className="h-10 rounded-md border bg-background px-3 text-sm"
            >
              <option value="">Link to an EPUB (optional)</option>
              {books.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
            </select>
          )}
        </div>

        <Button onClick={startUpload} disabled={queue.length === 0 || uploading} className="gap-2">
          {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          {uploading ? "Uploading…" : `Upload ${queue.length || ""} file${queue.length === 1 ? "" : "s"}`}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
