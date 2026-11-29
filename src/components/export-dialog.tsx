"use client";

import { useRef, useState } from "react";
import { Download, FileJson, FileSpreadsheet, FileText, Loader2, Upload } from "lucide-react";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function ExportDialog({ trigger }: { trigger?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<"all" | "annotations" | "vocabulary">("all");
  const [format, setFormat] = useState<"json" | "markdown" | "csv">("json");
  const [downloading, setDownloading] = useState(false);
  const [importing, setImporting] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);

  async function handleExport() {
    setDownloading(true);
    try {
      const url = `/api/export?format=${format}&scope=${scope}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const downloadUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = downloadUrl;
      const ext = format === "csv" ? "csv" : format === "json" ? "json" : "md";
      a.download = `maktaba-${scope}-${new Date().toISOString().slice(0, 10)}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(downloadUrl);
      toast.success(`Exported ${scope} as ${format.toUpperCase()}`);
      setOpen(false);
    } catch {
      toast.error("Failed to export data");
    } finally {
      setDownloading(false);
    }
  }

  async function handleImport(file: File) {
    setImporting(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/import", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Import failed");
      toast.success(
        `Imported ${data.importedVocabulary} vocabulary word(s) and ${data.importedAnnotations} highlight(s)`
      );
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to import backup");
    } finally {
      setImporting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="outline" size="sm">
            <Download className="h-4 w-4" />
            <span>Backup</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Export &amp; Import Data</DialogTitle>
          <DialogDescription>
            Export highlights and vocabulary to JSON, Markdown, or CSV, or restore a previous backup.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="export" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="export">Export</TabsTrigger>
            <TabsTrigger value="import">Import</TabsTrigger>
          </TabsList>

          <TabsContent value="export" className="space-y-4 pt-3">
            <div>
              <label className="mb-2 block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                What to Export
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "all", label: "Everything" },
                    { id: "annotations", label: "Highlights" },
                    { id: "vocabulary", label: "Vocabulary" },
                  ] as const
                ).map((opt) => (
                  <Button
                    key={opt.id}
                    type="button"
                    variant={scope === opt.id ? "default" : "outline"}
                    size="sm"
                    onClick={() => setScope(opt.id)}
                  >
                    {opt.label}
                  </Button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-2 block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                File Format
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setFormat("json")}
                  className={`flex cursor-pointer flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition-colors ${
                    format === "json" ? "border-primary bg-primary/5" : "hover:bg-accent"
                  }`}
                >
                  <FileJson className="h-4 w-4 text-primary" />
                  <span className="text-xs font-medium">JSON (.json)</span>
                  <span className="text-[11px] text-muted-foreground">Full backup</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFormat("markdown")}
                  className={`flex cursor-pointer flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition-colors ${
                    format === "markdown" ? "border-primary bg-primary/5" : "hover:bg-accent"
                  }`}
                >
                  <FileText className="h-4 w-4 text-primary" />
                  <span className="text-xs font-medium">Markdown</span>
                  <span className="text-[11px] text-muted-foreground">Obsidian</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFormat("csv")}
                  className={`flex cursor-pointer flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition-colors ${
                    format === "csv" ? "border-primary bg-primary/5" : "hover:bg-accent"
                  }`}
                >
                  <FileSpreadsheet className="h-4 w-4 text-primary" />
                  <span className="text-xs font-medium">CSV (.csv)</span>
                  <span className="text-[11px] text-muted-foreground">Anki / Excel</span>
                </button>
              </div>
            </div>

            <Button onClick={handleExport} disabled={downloading} className="w-full">
              <Download className="h-4 w-4" />
              {downloading ? "Preparing download..." : `Download ${format.toUpperCase()}`}
            </Button>
          </TabsContent>

          <TabsContent value="import" className="space-y-4 pt-3">
            <div
              onClick={() => !importing && importInputRef.current?.click()}
              className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-colors hover:border-primary/50 hover:bg-accent/40"
            >
              {importing ? (
                <>
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  <p className="mt-2 text-sm font-medium">Importing backup...</p>
                </>
              ) : (
                <>
                  <Upload className="h-8 w-8 text-muted-foreground" />
                  <p className="mt-2 text-sm font-medium">
                    Choose a <code>.json</code> or <code>.csv</code> backup file
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Restores vocabulary words and highlights into your account
                  </p>
                </>
              )}
              <input
                ref={importInputRef}
                type="file"
                accept=".json,.csv,application/json,text/csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImport(f);
                  e.target.value = "";
                }}
              />
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
