"use client";

import { useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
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

export function ExportDialog({ trigger }: { trigger?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<"all" | "annotations" | "vocabulary">("all");
  const [format, setFormat] = useState<"markdown" | "csv">("markdown");
  const [downloading, setDownloading] = useState(false);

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
      a.download = `maktaba-${scope}-${new Date().toISOString().slice(0, 10)}.${
        format === "csv" ? "csv" : "md"
      }`;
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

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="outline" size="sm">
            <Download className="h-4 w-4" />
            <span>Export</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Export Reading Data</DialogTitle>
          <DialogDescription>
            Download your highlights, notes, and vocabulary for Obsidian, Zettelkasten, or Anki.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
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
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFormat("markdown")}
                className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors ${
                  format === "markdown"
                    ? "border-primary bg-primary/5"
                    : "hover:bg-accent"
                }`}
              >
                <FileText className="h-5 w-5 text-primary" />
                <span className="text-sm font-medium">Markdown (.md)</span>
                <span className="text-xs text-muted-foreground">
                  Obsidian &amp; Zettelkasten
                </span>
              </button>
              <button
                type="button"
                onClick={() => setFormat("csv")}
                className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors ${
                  format === "csv"
                    ? "border-primary bg-primary/5"
                    : "hover:bg-accent"
                }`}
              >
                <FileSpreadsheet className="h-5 w-5 text-primary" />
                <span className="text-sm font-medium">CSV (.csv)</span>
                <span className="text-xs text-muted-foreground">
                  Anki &amp; Spreadsheets
                </span>
              </button>
            </div>
          </div>
        </div>

        <Button onClick={handleExport} disabled={downloading} className="w-full">
          <Download className="h-4 w-4" />
          {downloading ? "Preparing download..." : `Download ${format.toUpperCase()}`}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
