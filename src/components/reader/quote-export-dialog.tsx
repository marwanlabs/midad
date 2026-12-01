"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Image as ImageIcon, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";

type AspectRatioId = "1:1" | "4:5" | "9:16" | "16:9";
type TemplateId =
  | "parchment"
  | "midnight-gold"
  | "swiss"
  | "sage"
  | "twilight"
  | "book-page";

interface AspectPreset {
  id: AspectRatioId;
  label: string;
  platform: string;
  width: number;
  height: number;
}

const ASPECT_PRESETS: AspectPreset[] = [
  { id: "1:1", label: "1:1", platform: "Instagram Post", width: 1080, height: 1080 },
  { id: "4:5", label: "4:5", platform: "Instagram Portrait", width: 1080, height: 1350 },
  { id: "9:16", label: "9:16", platform: "Reels / Stories", width: 1080, height: 1920 },
  { id: "16:9", label: "16:9", platform: "Facebook / X", width: 1920, height: 1080 },
];

interface QuoteTemplate {
  id: TemplateId;
  name: string;
  bgStart: string;
  bgEnd: string;
  cardBg?: string;
  textColor: string;
  metaColor: string;
  accentColor: string;
  borderColor: string;
}

const TEMPLATES: QuoteTemplate[] = [
  {
    id: "parchment",
    name: "Warm Parchment",
    bgStart: "#F6EFE2",
    bgEnd: "#EAE0CC",
    textColor: "#2C241B",
    metaColor: "#6E5D4B",
    accentColor: "#B8860B",
    borderColor: "rgba(184, 134, 11, 0.35)",
  },
  {
    id: "midnight-gold",
    name: "Midnight Gold",
    bgStart: "#0E1117",
    bgEnd: "#1B1F2A",
    textColor: "#F5F2EA",
    metaColor: "#A8A29E",
    accentColor: "#EAB308",
    borderColor: "rgba(234, 179, 8, 0.35)",
  },
  {
    id: "swiss",
    name: "Minimalist Swiss",
    bgStart: "#FFFFFF",
    bgEnd: "#F8FAFC",
    textColor: "#0F172A",
    metaColor: "#64748B",
    accentColor: "#0F172A",
    borderColor: "rgba(15, 23, 42, 0.14)",
  },
  {
    id: "sage",
    name: "Botanical Sage",
    bgStart: "#DCE8DF",
    bgEnd: "#BBD0C1",
    textColor: "#1B2E22",
    metaColor: "#3F5A49",
    accentColor: "#2E6F40",
    borderColor: "rgba(46, 111, 64, 0.3)",
  },
  {
    id: "twilight",
    name: "Twilight Gradient",
    bgStart: "#1E1B4B",
    bgEnd: "#4C1D95",
    textColor: "#F8FAFC",
    metaColor: "#C4B5FD",
    accentColor: "#F472B6",
    borderColor: "rgba(244, 114, 182, 0.35)",
  },
  {
    id: "book-page",
    name: "Classic Book Page",
    bgStart: "#1F242D",
    bgEnd: "#14181F",
    cardBg: "#FCF9F2",
    textColor: "#231F1A",
    metaColor: "#6B6156",
    accentColor: "#9A3412",
    borderColor: "rgba(35, 31, 26, 0.16)",
  },
];

function isArabic(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split(/\n+/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/);
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function renderQuoteCanvas(
  canvas: HTMLCanvasElement,
  opts: {
    quote: string;
    bookTitle: string;
    bookAuthor: string | null;
    preset: AspectPreset;
    template: QuoteTemplate;
    googleFont: string;
    showMeta: boolean;
    showAccent: boolean;
    highlightHex?: string;
  }
) {
  const {
    quote,
    bookTitle,
    bookAuthor,
    preset,
    template,
    googleFont,
    showMeta,
    showAccent,
    highlightHex,
  } = opts;

  canvas.width = preset.width;
  canvas.height = preset.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const W = preset.width;
  const H = preset.height;
  const rtl = isArabic(quote);

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, template.bgStart);
  grad.addColorStop(1, template.bgEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Optional Book Page inner card
  const padX = Math.round(W * 0.11);
  const padY = Math.round(H * 0.11);
  if (template.cardBg) {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.35)";
    ctx.shadowBlur = 48;
    ctx.shadowOffsetY = 18;
    ctx.fillStyle = template.cardBg;
    const cardPad = Math.round(Math.min(W, H) * 0.065);
    ctx.beginPath();
    ctx.roundRect(cardPad, cardPad, W - cardPad * 2, H - cardPad * 2, 28);
    ctx.fill();
    ctx.restore();
  } else {
    // Subtle decorative frame
    ctx.strokeStyle = template.borderColor;
    ctx.lineWidth = 3;
    const framePad = Math.round(Math.min(W, H) * 0.05);
    ctx.strokeRect(framePad, framePad, W - framePad * 2, H - framePad * 2);
  }

  const contentW = W - padX * 2;
  const fontFamily = `'${googleFont}', Georgia, serif`;
  const accent = highlightHex || template.accentColor;

  // Auto-fit font size based on quote length and canvas dimensions
  const baseSize = Math.round(Math.min(W, H) * 0.055);
  let fontSize = baseSize;
  let lines: string[] = [];
  const maxTextHeight = H * 0.56;

  while (fontSize >= 26) {
    ctx.font = `500 ${fontSize}px ${fontFamily}`;
    lines = wrapLines(ctx, quote.trim(), contentW);
    const totalH = lines.length * fontSize * 1.55;
    if (totalH <= maxTextHeight) break;
    fontSize -= 3;
  }

  const lineHeight = fontSize * 1.55;
  const blockH = lines.length * lineHeight;
  const startY = Math.round((H - blockH) / 2 - (showMeta ? 28 : 0));

  // Decorative opening quote mark / accent bar
  if (showAccent) {
    ctx.fillStyle = accent;
    const barW = Math.round(Math.min(W, H) * 0.09);
    const barX = rtl ? W - padX - barW : padX;
    ctx.beginPath();
    ctx.roundRect(barX, startY - fontSize * 1.05, barW, 8, 4);
    ctx.fill();
  }

  // Quote text
  ctx.fillStyle = template.textColor;
  ctx.font = `500 ${fontSize}px ${fontFamily}`;
  ctx.textBaseline = "top";
  ctx.direction = rtl ? "rtl" : "ltr";
  ctx.textAlign = rtl ? "right" : "left";

  const textX = rtl ? W - padX : padX;
  lines.forEach((line, i) => {
    ctx.fillText(line, textX, startY + i * lineHeight);
  });

  // Attribution footer
  if (showMeta) {
    const metaY = Math.min(H - padY - 56, startY + blockH + Math.round(fontSize * 0.9));
    const metaSize = Math.max(22, Math.round(Math.min(W, H) * 0.024));
    ctx.fillStyle = template.metaColor;
    ctx.font = `600 ${metaSize}px ${fontFamily}`;
    const titleRtl = isArabic(bookTitle);
    ctx.direction = titleRtl ? "rtl" : "ltr";
    ctx.textAlign = rtl ? "right" : "left";
    ctx.fillText(bookTitle, textX, metaY);

    if (bookAuthor) {
      ctx.font = `400 ${Math.round(metaSize * 0.85)}px ${fontFamily}`;
      ctx.fillText(`— ${bookAuthor}`, textX, metaY + metaSize * 1.45);
    }
  }
}

interface QuoteExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quote: string;
  bookTitle: string;
  bookAuthor: string | null;
  googleFont: string;
  highlightHex?: string;
}

export function QuoteExportDialog({
  open,
  onOpenChange,
  quote,
  bookTitle,
  bookAuthor,
  googleFont,
  highlightHex,
}: QuoteExportDialogProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [aspectId, setAspectId] = useState<AspectRatioId>("1:1");
  const [templateId, setTemplateId] = useState<TemplateId>("parchment");
  const [showMeta, setShowMeta] = useState(true);
  const [showAccent, setShowAccent] = useState(true);

  const preset = ASPECT_PRESETS.find((p) => p.id === aspectId) || ASPECT_PRESETS[0];
  const template = TEMPLATES.find((t) => t.id === templateId) || TEMPLATES[0];

  useEffect(() => {
    if (!open || !quote) return;
    let cancelled = false;
    const draw = () => {
      if (cancelled || !canvasRef.current) return;
      renderQuoteCanvas(canvasRef.current, {
        quote,
        bookTitle,
        bookAuthor,
        preset,
        template,
        googleFont,
        showMeta,
        showAccent,
        highlightHex,
      });
    };
    if (document.fonts?.ready) {
      document.fonts.ready.then(draw).catch(draw);
    } else {
      draw();
    }
    return () => {
      cancelled = true;
    };
  }, [open, quote, bookTitle, bookAuthor, preset, template, googleFont, showMeta, showAccent, highlightHex]);

  function handleDownload() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `quote-${aspectId.replace(":", "x")}-${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Quote PNG downloaded");
    }, "image/png");
  }

  async function handleShare() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      try {
        const file = new File([blob], "quote.png", { type: "image/png" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: bookTitle,
            text: quote,
          });
          return;
        }
      } catch {
        // user cancelled or unsupported
      }
      handleDownload();
    }, "image/png");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-primary" />
            <DialogTitle>Export Quote as PNG</DialogTitle>
          </div>
          <DialogDescription>
            Choose an aspect ratio and design template to download a crisp high-resolution quote image.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Live Scaled Preview */}
          <div className="flex items-center justify-center rounded-xl border bg-muted/40 p-4">
            <canvas
              ref={canvasRef}
              className="max-h-[38dvh] w-auto max-w-full rounded-lg shadow-md"
            />
          </div>

          {/* Aspect Ratio Picker */}
          <div className="space-y-1.5">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Aspect Ratio
            </span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {ASPECT_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setAspectId(p.id)}
                  className={`cursor-pointer rounded-xl border px-3 py-2 text-start transition-colors ${
                    aspectId === p.id
                      ? "border-primary bg-primary/10 text-foreground"
                      : "hover:bg-accent"
                  }`}
                >
                  <div className="text-xs font-semibold">{p.label}</div>
                  <div className="text-[10px] text-muted-foreground">{p.platform}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Design Template Picker */}
          <div className="space-y-1.5">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Design Style
            </span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setTemplateId(tpl.id)}
                  style={{
                    background: `linear-gradient(135deg, ${tpl.bgStart}, ${tpl.bgEnd})`,
                    color: tpl.cardBg ? "#F8FAFC" : tpl.textColor,
                  }}
                  className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2.5 text-xs font-medium transition-all ${
                    templateId === tpl.id ? "ring-2 ring-primary" : "opacity-90 hover:opacity-100"
                  }`}
                >
                  <span>{tpl.name}</span>
                  <span
                    className="h-3 w-3 rounded-full border border-white/30"
                    style={{ backgroundColor: tpl.accentColor }}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Toggles */}
          <div className="flex flex-wrap items-center gap-5 rounded-xl border bg-muted/30 px-3.5 py-2.5 text-xs">
            <label className="flex items-center gap-2">
              <Switch checked={showMeta} onCheckedChange={setShowMeta} />
              <span>Book title &amp; author</span>
            </label>
            <label className="flex items-center gap-2">
              <Switch checked={showAccent} onCheckedChange={setShowAccent} />
              <span>Accent bar</span>
            </label>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2">
            <Button onClick={handleDownload} className="flex-1">
              <Download className="h-4 w-4" />
              Download PNG ({preset.width}×{preset.height})
            </Button>
            <Button variant="outline" onClick={handleShare}>
              <Share2 className="h-4 w-4" />
              Share
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
