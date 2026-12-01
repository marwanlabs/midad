"use client";

import { useEffect, useState } from "react";
import type { ClockFormat } from "@/lib/reader-config";

interface ReadingClockProps {
  visible: boolean;
  format: ClockFormat;
  showHud: boolean;
  fgColor: string;
  surfaceColor: string;
  borderColor: string;
}

function formatNow(format: ClockFormat): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit",
      hour12: format === "12h",
    }).format(new Date());
  } catch {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }
}

export function ReadingClock({
  visible,
  format,
  showHud,
  fgColor,
  surfaceColor,
  borderColor,
}: ReadingClockProps) {
  const [timeText, setTimeText] = useState("");

  useEffect(() => {
    if (!visible) return;
    setTimeText(formatNow(format));
    const timer = setInterval(() => {
      setTimeText(formatNow(format));
    }, 15_000);
    return () => clearInterval(timer);
  }, [visible, format]);

  if (!visible || !timeText) return null;

  return (
    <div
      aria-label="Current time"
      className={`pointer-events-none fixed end-3 z-20 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tabular-nums opacity-80 shadow-xs backdrop-blur-sm transition-[top] duration-200 ${
        showHud ? "top-16" : "top-2.5"
      }`}
      style={{
        color: fgColor,
        backgroundColor: surfaceColor,
        borderColor,
      }}
    >
      {timeText}
    </div>
  );
}
