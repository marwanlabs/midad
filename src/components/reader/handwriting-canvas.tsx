"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Eraser, PenTool, Redo2, Undo2 } from "lucide-react";
import { DeleteSwallowButton } from "@/components/ui/delete-swallow-button";
import { Button } from "@/components/ui/button";

interface StrokePoint {
  x: number;
  y: number;
  p: number;
}

interface Stroke {
  color: string;
  size: number;
  isEraser?: boolean;
  points: StrokePoint[];
}

export interface HandwritingDoc {
  version: 1;
  width: number;
  height: number;
  strokes: Stroke[];
}

const CANVAS_W = 640;
const CANVAS_H = 340;

const INK_COLORS = [
  { id: "auto", label: "Ink", value: "auto" },
  { id: "blue", label: "Blue", value: "#2563EB" },
  { id: "red", label: "Red", value: "#DC2626" },
  { id: "emerald", label: "Green", value: "#059669" },
  { id: "amber", label: "Amber", value: "#D97706" },
];

const STROKE_SIZES = [
  { id: "thin", label: "S", value: 2 },
  { id: "med", label: "M", value: 4 },
  { id: "bold", label: "L", value: 7 },
];

type PaperGuide = "blank" | "lined" | "dotted";

export function parseHandwritingDoc(raw: string | null | undefined): HandwritingDoc | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<HandwritingDoc>;
    if (parsed && Array.isArray(parsed.strokes) && parsed.strokes.length > 0) {
      return {
        version: 1,
        width: typeof parsed.width === "number" ? parsed.width : CANVAS_W,
        height: typeof parsed.height === "number" ? parsed.height : CANVAS_H,
        strokes: parsed.strokes,
      };
    }
  } catch {
    // ignore invalid JSON
  }
  return null;
}

function drawStrokesOnContext(
  ctx: CanvasRenderingContext2D,
  strokes: Stroke[],
  width: number,
  height: number,
  isDark: boolean,
  guide: PaperGuide
) {
  ctx.clearRect(0, 0, width, height);

  // Paper guide background
  if (guide === "lined") {
    ctx.strokeStyle = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)";
    ctx.lineWidth = 1;
    for (let y = 36; y < height; y += 34) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  } else if (guide === "dotted") {
    ctx.fillStyle = isDark ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.14)";
    for (let y = 24; y < height; y += 24) {
      for (let x = 24; x < width; x += 24) {
        ctx.beginPath();
        ctx.arc(x, y, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (stroke.isEraser) {
      ctx.globalCompositeOperation = "destination-out";
      ctx.strokeStyle = "rgba(0,0,0,1)";
      ctx.lineWidth = stroke.size * 3.5;
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle =
        stroke.color === "auto" ? (isDark ? "#F5F5F4" : "#1C1917") : stroke.color;
      ctx.lineWidth = stroke.size;
    }

    const pts = stroke.points;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    if (pts.length === 1) {
      ctx.lineTo(pts[0].x + 0.1, pts[0].y + 0.1);
    } else {
      for (let i = 1; i < pts.length - 1; i++) {
        const midX = (pts[i].x + pts[i + 1].x) / 2;
        const midY = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
    }
    ctx.stroke();
    ctx.restore();
  }
}

interface HandwritingCanvasProps {
  value: string | null;
  onChange: (nextJson: string | null) => void;
  isDark?: boolean;
}

export function HandwritingCanvas({
  value,
  onChange,
  isDark = false,
}: HandwritingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [strokes, setStrokes] = useState<Stroke[]>(() => {
    return parseHandwritingDoc(value)?.strokes || [];
  });
  const [redoStack, setRedoStack] = useState<Stroke[]>([]);
  const [tool, setTool] = useState<"pen" | "eraser">("pen");
  const [inkColor, setInkColor] = useState("auto");
  const [strokeSize, setStrokeSize] = useState(4);
  const [guide, setGuide] = useState<PaperGuide>("lined");
  const drawingRef = useRef<Stroke | null>(null);

  const emitChange = useCallback(
    (nextStrokes: Stroke[]) => {
      if (nextStrokes.length === 0) {
        onChange(null);
      } else {
        const doc: HandwritingDoc = {
          version: 1,
          width: CANVAS_W,
          height: CANVAS_H,
          strokes: nextStrokes,
        };
        onChange(JSON.stringify(doc));
      }
    },
    [onChange]
  );

  // Sync external reset
  useEffect(() => {
    const parsed = parseHandwritingDoc(value);
    if (!parsed && strokes.length > 0 && !drawingRef.current) {
      setStrokes([]);
      setRedoStack([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const redraw = useCallback(
    (list: Stroke[], activeStroke?: Stroke | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const all = activeStroke ? [...list, activeStroke] : list;
      drawStrokesOnContext(ctx, all, CANVAS_W, CANVAS_H, isDark, guide);
    },
    [isDark, guide]
  );

  useEffect(() => {
    redraw(strokes, null);
  }, [strokes, redraw]);

  function getPoint(e: React.PointerEvent<HTMLCanvasElement>): StrokePoint {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_W / rect.width;
    const scaleY = CANVAS_H / rect.height;
    return {
      x: Math.round((e.clientX - rect.left) * scaleX * 10) / 10,
      y: Math.round((e.clientY - rect.top) * scaleY * 10) / 10,
      p: e.pressure && e.pressure > 0 ? Math.round(e.pressure * 100) / 100 : 0.5,
    };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getPoint(e);
    const stroke: Stroke = {
      color: inkColor,
      size: strokeSize,
      isEraser: tool === "eraser",
      points: [pt],
    };
    drawingRef.current = stroke;
    redraw(strokes, stroke);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    drawingRef.current.points.push(getPoint(e));
    redraw(strokes, drawingRef.current);
  }

  function handlePointerUp() {
    if (!drawingRef.current) return;
    const finished = drawingRef.current;
    drawingRef.current = null;
    const next = [...strokes, finished];
    setStrokes(next);
    setRedoStack([]);
    emitChange(next);
  }

  function handleUndo() {
    if (strokes.length === 0) return;
    const last = strokes[strokes.length - 1];
    const next = strokes.slice(0, -1);
    setStrokes(next);
    setRedoStack((r) => [last, ...r]);
    emitChange(next);
  }

  function handleRedo() {
    if (redoStack.length === 0) return;
    const [first, ...rest] = redoStack;
    const next = [...strokes, first];
    setStrokes(next);
    setRedoStack(rest);
    emitChange(next);
  }

  function handleClear() {
    setStrokes([]);
    setRedoStack([]);
    emitChange([]);
  }

  return (
    <div className="space-y-2">
      {/* Compact Ink Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl border bg-muted/40 px-2 py-1.5">
        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="icon"
            variant={tool === "pen" ? "default" : "ghost"}
            className="h-7 w-7"
            onClick={() => setTool("pen")}
            title="Pen"
          >
            <PenTool className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant={tool === "eraser" ? "default" : "ghost"}
            className="h-7 w-7"
            onClick={() => setTool("eraser")}
            title="Eraser"
          >
            <Eraser className="h-3.5 w-3.5" />
          </Button>

          <span className="mx-1 h-4 w-px bg-border" />

          {INK_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              title={c.label}
              onClick={() => {
                setTool("pen");
                setInkColor(c.value);
              }}
              className={`h-5 w-5 cursor-pointer rounded-full border-2 transition-transform ${
                tool === "pen" && inkColor === c.value
                  ? "scale-110 border-primary"
                  : "border-transparent"
              }`}
              style={{
                backgroundColor:
                  c.value === "auto" ? (isDark ? "#F5F5F4" : "#1C1917") : c.value,
              }}
            />
          ))}

          <span className="mx-1 h-4 w-px bg-border" />

          {STROKE_SIZES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStrokeSize(s.value)}
              className={`h-6 w-6 cursor-pointer rounded-md text-[10px] font-semibold transition-colors ${
                strokeSize === s.value
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-accent"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              setGuide((g) =>
                g === "lined" ? "dotted" : g === "dotted" ? "blank" : "lined"
              )
            }
            className="cursor-pointer rounded-md border px-1.5 py-0.5 text-[10px] capitalize hover:bg-accent"
            title="Switch paper guide"
          >
            {guide}
          </button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            disabled={strokes.length === 0}
            onClick={handleUndo}
            title="Undo"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            disabled={redoStack.length === 0}
            onClick={handleRedo}
            title="Redo"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </Button>
          <DeleteSwallowButton
            size="icon"
            variant="ghost"
            className="h-7 w-7 text-muted-foreground hover:text-destructive"
            iconClassName="h-3.5 w-3.5"
            disabled={strokes.length === 0}
            onDelete={handleClear}
            title="Clear canvas"
          />
        </div>
      </div>

      {/* Drawing Surface */}
      <div className="overflow-hidden rounded-xl border bg-background">
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="block h-44 w-full cursor-crosshair touch-none sm:h-52"
        />
      </div>
    </div>
  );
}

export function HandwritingPreview({
  data,
  isDark = false,
}: {
  data: string | null | undefined;
  isDark?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const doc = parseHandwritingDoc(data);

  useEffect(() => {
    if (!doc || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;
    drawStrokesOnContext(ctx, doc.strokes, doc.width, doc.height, isDark, "blank");
  }, [doc, isDark]);

  if (!doc) return null;

  return (
    <canvas
      ref={canvasRef}
      width={doc.width}
      height={doc.height}
      className="mt-1.5 h-20 w-full rounded-lg border bg-muted/20 object-contain"
    />
  );
}
